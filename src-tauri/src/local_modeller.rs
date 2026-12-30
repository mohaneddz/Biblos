//! Builds 3D models on this computer. The networks run in Python, in an environment of their own that is
//! installed on request, and this side starts that program and passes on what it reports.

use serde::Serialize;
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Mutex;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager, State};
use tokio::io::{AsyncBufReadExt, AsyncRead, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::oneshot;

/// Bumped when the environment or the networks change, so an old installation is offered an update.
const VERSION: &str = "1";
const SCRIPTS: &str = "localModeller";
const LEAST_SPLATS: u32 = 32_768;
const MOST_SPLATS: u32 = 1_048_576;
/// Lines of Python's own output kept for an error message.
const TAIL_LINES: usize = 12;

/// Minimum Q8 GGUF weights required to run local TRELLIS.2 (`512` resolution).
const TRELLIS_REQUIRED_WEIGHTS: &[&str] = &[
    "dinov3.gguf",
    "ss_dec.gguf",
    "ss_flow.gguf",
    "shape_dec.gguf",
    "shape_flow_512.gguf",
    "tex_dec.gguf",
    "tex_flow_512.gguf",
];

const TRELLIS_HI_RES_WEIGHTS: &[&str] = &[
    "shape_flow_1024.gguf",
    "tex_flow_1024.gguf",
];

/// The program at work. Only one runs at a time, because the graphics card has room for one.
#[derive(Default)]
pub struct Running {
    stop: Mutex<Option<oneshot::Sender<()>>>,
    /// The last thing it reported, for the page to ask after.
    latest: Mutex<Option<Value>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalModeller {
    installed: bool,
    /// Missing when there is no NVIDIA card, or its driver does not answer.
    graphics_card: Option<GraphicsCard>,
    installer_found: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalTrellis {
    installed: bool,
    high_res_ready: bool,
    graphics_card: Option<GraphicsCard>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GraphicsCard {
    name: String,
    total_megabytes: u32,
    free_megabytes: u32,
}

fn home(app: &AppHandle) -> Result<PathBuf, String> {
    let folder = match std::env::var_os("BIBLOS_MODELLER_DIR") {
        Some(folder) => PathBuf::from(folder),
        None => app
            .path()
            .home_dir()
            .map_err(|error| error.to_string())?
            .join(".biblos")
            .join("modeller"),
    };
    std::fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
    Ok(folder)
}

fn scripts(app: &AppHandle) -> Result<PathBuf, String> {
    if cfg!(debug_assertions) {
        return Ok(Path::new(env!("CARGO_MANIFEST_DIR")).join(SCRIPTS));
    }
    let bundled = app
        .path()
        .resource_dir()
        .map_err(|error| error.to_string())?
        .join(SCRIPTS);
    // Windows gives this path a \\?\ prefix that Python and uv do not accept.
    let plain = bundled.to_string_lossy().trim_start_matches(r"\\?\").to_string();
    Ok(PathBuf::from(plain))
}

fn python_in(home: &Path) -> PathBuf {
    let environment = home.join("environment");
    if cfg!(windows) {
        environment.join("Scripts").join("python.exe")
    } else {
        environment.join("bin").join("python")
    }
}

fn is_installed(home: &Path) -> bool {
    python_in(home).exists()
        && std::fs::read_to_string(home.join("version")).is_ok_and(|version| version == VERSION)
}

fn quiet_command(program: impl AsRef<std::ffi::OsStr>) -> Command {
    let mut command = Command::new(program);
    command.kill_on_drop(true).stdin(Stdio::null());
    #[cfg(windows)]
    command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    command
}

fn parse_card(line: &str) -> Option<GraphicsCard> {
    let mut parts = line.rsplitn(3, ',').map(str::trim);
    let free_megabytes = parts.next()?.parse().ok()?;
    let total_megabytes = parts.next()?.parse().ok()?;
    let name = parts.next()?.to_string();
    Some(GraphicsCard { name, total_megabytes, free_megabytes })
}

async fn graphics_card() -> Option<GraphicsCard> {
    let output = quiet_command("nvidia-smi")
        .args(["--query-gpu=name,memory.total,memory.free", "--format=csv,noheader,nounits"])
        .output()
        .await
        .ok()?;
    let text = String::from_utf8_lossy(&output.stdout).into_owned();
    text.lines().filter_map(parse_card).max_by_key(|card| card.total_megabytes)
}

#[tauri::command]
pub async fn local_modeller_status(app: AppHandle) -> Result<LocalModeller, String> {
    let installer_found = quiet_command("uv")
        .arg("--version")
        .output()
        .await
        .is_ok_and(|output| output.status.success());
    Ok(LocalModeller {
        installed: is_installed(&home(&app)?),
        graphics_card: graphics_card().await,
        installer_found,
    })
}

async fn each_line(stream: impl AsyncRead + Unpin, mut act: impl FnMut(&str)) {
    let mut lines = BufReader::new(stream).lines();
    while let Ok(Some(line)) = lines.next_line().await {
        act(&line);
    }
}

/// The programs report as lines of JSON that name the stage they are at. Anything else is Python talking.
fn stage_in(line: &str) -> Option<Value> {
    serde_json::from_str::<Value>(line)
        .ok()
        .filter(|message| message["stage"].is_string())
}

/// Follows a program to its end or until it is stopped, noting what it reports. The error is "cancelled", or the last things the program said.
async fn follow(
    mut command: Command,
    running: &Running,
) -> Result<(), String> {
    let (stop, stopped) = oneshot::channel();
    {
        let mut current = running.stop.lock().map_err(|error| error.to_string())?;
        if current.as_ref().is_some_and(|stop| !stop.is_closed()) {
            return Err("busy".to_string());
        }
        *current = Some(stop);
        *running.latest.lock().map_err(|error| error.to_string())? = None;
    }

    let mut child: Child = command
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| error.to_string())?;
    let (stdout, stderr) = (child.stdout.take(), child.stderr.take());
    let tail = Mutex::new(std::collections::VecDeque::new());
    let hear = |line: &str| {
        if let Some(message) = stage_in(line) {
            *running.latest.lock().unwrap() = Some(message);
        } else if !line.trim().is_empty() {
            let mut tail = tail.lock().unwrap();
            if tail.len() == TAIL_LINES {
                tail.pop_front();
            }
            tail.push_back(line.to_string());
        }
    };

    let finished = async {
        tokio::join!(
            async { if let Some(stream) = stdout { each_line(stream, &hear).await } },
            async { if let Some(stream) = stderr { each_line(stream, &hear).await } },
        );
        child.wait().await
    };
    let status = tokio::select! {
        status = finished => status.map_err(|error| error.to_string())?,
        _ = stopped => return Err("cancelled".to_string()),
    };

    if status.success() {
        return Ok(());
    }
    let latest = running.latest.lock().map_err(|error| error.to_string())?;
    let reason = latest
        .as_ref()
        .and_then(|message| message["reason"].as_str())
        .filter(|reason| *reason != "failed");
    match reason {
        Some(reason) => Err(reason.to_string()),
        None => Err(Vec::from(tail.into_inner().unwrap_or_default()).join("\n")),
    }
}

/// Installs the environment, then the networks. Both pick up where they left off when run again.
#[tauri::command]
pub async fn install_local_modeller(
    app: AppHandle,
    running: State<'_, Running>,
) -> Result<(), String> {
    let (home, scripts) = (home(&app)?, scripts(&app)?);
    let mut environment = quiet_command("uv");
    environment
        .args(["sync", "--frozen", "--no-progress", "--project"])
        .arg(&scripts)
        .env("UV_PROJECT_ENVIRONMENT", home.join("environment"))
        .env("UV_HTTP_TIMEOUT", "300");
    follow(environment, &running).await?;

    let mut weights = quiet_command(python_in(&home));
    weights
        .arg("-u")
        .arg(scripts.join("weights.py"))
        .arg(home.join("weights"))
        .env("PYTHONDONTWRITEBYTECODE", "1");
    follow(weights, &running).await?;
    std::fs::write(home.join("version"), VERSION).map_err(|error| error.to_string())
}

fn number_in(request: &Request<'_>, name: &str) -> Option<u32> {
    request.headers().get(name)?.to_str().ok()?.parse().ok()
}

/// Builds a model from the cut-out in the request body.
#[tauri::command]
pub async fn make_local_model(
    app: AppHandle,
    running: State<'_, Running>,
    request: Request<'_>,
) -> Result<Response, String> {
    let InvokeBody::Raw(picture) = request.body() else {
        return Err("The cut-out did not arrive as a file.".to_string());
    };
    let splats = number_in(&request, "x-splats").unwrap_or(262_144).clamp(LEAST_SPLATS, MOST_SPLATS);
    let steps = number_in(&request, "x-steps").unwrap_or(50).clamp(8, 100);

    let (home, scripts) = (home(&app)?, scripts(&app)?);
    if !is_installed(&home) {
        return Err("notInstalled".to_string());
    }
    let (image, result) = (home.join("picture.png"), home.join("model.ply"));
    std::fs::write(&image, picture).map_err(|error| error.to_string())?;
    let _ = std::fs::remove_file(&result);

    let mut command = quiet_command(python_in(&home));
    command
        .arg("-u")
        .arg(scripts.join("generate.py"))
        .arg("--image")
        .arg(&image)
        .arg("--out")
        .arg(&result)
        .arg("--weights")
        .arg(home.join("weights"))
        .arg("--latents")
        .arg(home.join("latents"))
        .args(["--splats", &splats.to_string(), "--steps", &steps.to_string()])
        .env("HF_HUB_OFFLINE", "1")
        .env("PYTHONDONTWRITEBYTECODE", "1");
    follow(command, &running).await?;

    let model = std::fs::read(&result).map_err(|error| error.to_string())?;
    let _ = std::fs::remove_file(&image);
    let _ = std::fs::remove_file(&result);
    Ok(Response::new(model))
}

fn trellis_home(app: &AppHandle) -> Result<PathBuf, String> {
    let folder = match std::env::var_os("BIBLOS_TRELLIS_DIR") {
        Some(folder) => PathBuf::from(folder),
        None => app
            .path()
            .home_dir()
            .map_err(|error| error.to_string())?
            .join(".biblos")
            .join("trellis"),
    };
    std::fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
    Ok(folder)
}

fn trellis_cli_in(home: &Path) -> PathBuf {
    let bin = if cfg!(windows) { "trellis-cli.exe" } else { "trellis-cli" };
    home.join("runtime").join(bin)
}

fn is_trellis_installed(home: &Path) -> bool {
    let models = home.join("models");
    trellis_cli_in(home).exists()
        && TRELLIS_REQUIRED_WEIGHTS
            .iter()
            .all(|file| models.join(file).exists())
}

fn is_trellis_high_res_ready(home: &Path) -> bool {
    let models = home.join("models");
    TRELLIS_HI_RES_WEIGHTS
        .iter()
        .all(|file| models.join(file).exists())
}

#[tauri::command]
pub async fn local_trellis_status(app: AppHandle) -> Result<LocalTrellis, String> {
    let dir = trellis_home(&app)?;
    Ok(LocalTrellis {
        installed: is_trellis_installed(&dir),
        high_res_ready: is_trellis_high_res_ready(&dir),
        graphics_card: graphics_card().await,
    })
}

/// Maps verbose lines from `trellis-cli` into the same stage JSON protocol used by the frontend.
fn trellis_stage_in(line: &str) -> Option<Value> {
    let lower = line.to_ascii_lowercase();
    if lower.contains("[1/") || lower.contains("[2/") || lower.contains("dinov3") || lower.contains("birefnet") {
        return Some(serde_json::json!({ "stage": "looking", "share": 0.6 }));
    }
    if lower.contains("[3/") || lower.contains("ss_flow") || lower.contains("sparse-structure") {
        return Some(serde_json::json!({ "stage": "shaping", "share": 0.25 }));
    }
    if lower.contains("[4/") || lower.contains("shape_flow") {
        return Some(serde_json::json!({ "stage": "shaping", "share": 0.6 }));
    }
    if lower.contains("[5/") || lower.contains("shape_dec") || lower.contains("remesh_dc") {
        return Some(serde_json::json!({ "stage": "shaping", "share": 0.85 }));
    }
    if lower.contains("[6/") || lower.contains("tex_flow") || lower.contains("tex_dec") {
        return Some(serde_json::json!({ "stage": "detailing", "share": 0.5 }));
    }
    if lower.contains("[7/") || lower.contains("uv_bake") || lower.contains("textured glb") {
        return Some(serde_json::json!({ "stage": "detailing", "share": 0.9 }));
    }
    None
}

/// Follows `trellis-cli`, translating its verbose log lines into live frontend progress stages.
async fn follow_trellis(mut command: Command, running: &Running) -> Result<(), String> {
    let (stop, stopped) = oneshot::channel();
    {
        let mut current = running.stop.lock().map_err(|error| error.to_string())?;
        if current.as_ref().is_some_and(|stop| !stop.is_closed()) {
            return Err("busy".to_string());
        }
        *current = Some(stop);
        *running.latest.lock().map_err(|error| error.to_string())? =
            Some(serde_json::json!({ "stage": "looking", "share": 0.1 }));
    }

    let mut child: Child = command
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| error.to_string())?;
    let (stdout, stderr) = (child.stdout.take(), child.stderr.take());
    let tail = Mutex::new(std::collections::VecDeque::new());
    let hear = |line: &str| {
        if let Some(message) = trellis_stage_in(line) {
            *running.latest.lock().unwrap() = Some(message);
        }
        if !line.trim().is_empty() {
            let mut tail = tail.lock().unwrap();
            if tail.len() == TAIL_LINES {
                tail.pop_front();
            }
            tail.push_back(line.to_string());
        }
    };

    let finished = async {
        tokio::join!(
            async { if let Some(stream) = stdout { each_line(stream, &hear).await } },
            async { if let Some(stream) = stderr { each_line(stream, &hear).await } },
        );
        child.wait().await
    };
    let status = tokio::select! {
        status = finished => status.map_err(|error| error.to_string())?,
        _ = stopped => return Err("cancelled".to_string()),
    };

    if status.success() {
        *running.latest.lock().map_err(|error| error.to_string())? = None;
        return Ok(());
    }
    let text = Vec::from(tail.into_inner().unwrap_or_default()).join("\n");
    if text.to_ascii_lowercase().contains("out of memory") {
        return Err("outOfMemory".to_string());
    }
    Err(text)
}

#[tauri::command]
pub async fn install_local_trellis(
    app: AppHandle,
    running: State<'_, Running>,
) -> Result<(), String> {
    let (dir, scripts) = (trellis_home(&app)?, scripts(&app)?);
    let idol_home = home(&app)?;
    let python = if python_in(&idol_home).exists() {
        python_in(&idol_home)
    } else {
        PathBuf::from("python")
    };
    let mut cmd = quiet_command(python);
    cmd.arg("-u")
        .arg(scripts.join("trellis_weights.py"))
        .arg(&dir)
        .env("PYTHONDONTWRITEBYTECODE", "1");
    follow(cmd, &running).await
}

#[tauri::command]
pub async fn make_local_trellis_model(
    app: AppHandle,
    running: State<'_, Running>,
    request: Request<'_>,
) -> Result<Response, String> {
    let InvokeBody::Raw(picture) = request.body() else {
        return Err("The cut-out did not arrive as a file.".to_string());
    };
    let res = match number_in(&request, "x-res").unwrap_or(512) {
        1024 => 1024,
        _ => 512,
    };
    let steps = number_in(&request, "x-steps").unwrap_or(12).clamp(4, 30);

    let dir = trellis_home(&app)?;
    if !is_trellis_installed(&dir) {
        return Err("notInstalled".to_string());
    }
    let effective_res = if res == 1024 && !is_trellis_high_res_ready(&dir) {
        512
    } else {
        res
    };

    let (image, result) = (dir.join("picture.png"), dir.join("model.glb"));
    std::fs::write(&image, picture).map_err(|error| error.to_string())?;
    let _ = std::fs::remove_file(&result);

    let mut command = quiet_command(trellis_cli_in(&dir));
    command
        .arg("--image")
        .arg(&image)
        .arg("--output")
        .arg(&result)
        .arg("--models")
        .arg(dir.join("models"))
        .args([
            "--res",
            &effective_res.to_string(),
            "--steps",
            &steps.to_string(),
            "--webp",
            "off",
            "--require-gpu",
            "-v",
        ]);
    follow_trellis(command, &running).await?;

    let model = std::fs::read(&result).map_err(|error| error.to_string())?;
    let _ = std::fs::remove_file(&image);
    let _ = std::fs::remove_file(&result);
    let _ = std::fs::remove_file(dir.join("model_base.png"));
    let _ = std::fs::remove_file(dir.join("model.ply"));
    Ok(Response::new(model))
}

/// Null until the running program has said something.
#[tauri::command]
pub fn local_modeller_progress(running: State<'_, Running>) -> Option<Value> {
    running.latest.lock().ok()?.clone()
}

#[tauri::command]
pub fn stop_local_modeller(running: State<'_, Running>) {
    if let Ok(mut current) = running.stop.lock() {
        if let Some(stop) = current.take() {
            let _ = stop.send(());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{parse_card, stage_in};

    #[test]
    fn tells_reports_from_other_output() {
        assert_eq!(stage_in(r#"{"stage": "shaping", "share": 0.5}"#).unwrap()["share"], 0.5);
        assert!(stage_in("UserWarning: something").is_none());
        assert!(stage_in("[1, 2]").is_none());
    }

    #[test]
    fn reads_a_graphics_card() {
        let card = parse_card("NVIDIA GeForce RTX 4070 Laptop GPU, 8188, 1582").unwrap();
        assert_eq!(card.name, "NVIDIA GeForce RTX 4070 Laptop GPU");
        assert_eq!((card.total_megabytes, card.free_megabytes), (8188, 1582));
        assert!(parse_card("No devices were found").is_none());
    }
}
