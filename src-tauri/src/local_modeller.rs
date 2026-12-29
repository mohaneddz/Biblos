//! Builds 3D models on this computer. The networks run in Python, in an environment of their own that is
//! installed on request, and this side starts that program and passes on what it reports.

use serde::Serialize;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Mutex;
use tauri::ipc::{Channel, InvokeBody, Request, Response};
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

/// Stops the running program. Only one runs at a time, because the graphics card has room for one.
#[derive(Default)]
pub struct Running(Mutex<Option<oneshot::Sender<()>>>);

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

/// Follows a program to its end or until it is stopped. `report` finds the messages in its output.
/// The error is "cancelled", or the last things the program said.
async fn follow(
    mut command: Command,
    running: &Running,
    progress: &Channel<Value>,
    report: impl Fn(&str) -> Option<Value>,
) -> Result<Option<Value>, String> {
    let (stop, stopped) = oneshot::channel();
    {
        let mut current = running.0.lock().map_err(|error| error.to_string())?;
        if current.as_ref().is_some_and(|stop| !stop.is_closed()) {
            return Err("busy".to_string());
        }
        *current = Some(stop);
    }

    let mut child: Child = command
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| error.to_string())?;
    let (stdout, stderr) = (child.stdout.take(), child.stderr.take());
    let last_message = Mutex::new(None);
    let tail = Mutex::new(std::collections::VecDeque::new());
    let hear = |line: &str| {
        if let Some(message) = report(line) {
            let _ = progress.send(message.clone());
            *last_message.lock().unwrap() = Some(message);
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

    let message = last_message.into_inner().unwrap_or(None);
    if status.success() {
        return Ok(message);
    }
    let reason = message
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
    progress: Channel<Value>,
) -> Result<(), String> {
    let (home, scripts) = (home(&app)?, scripts(&app)?);
    let mut environment = quiet_command("uv");
    environment
        .args(["sync", "--frozen", "--no-progress", "--project"])
        .arg(&scripts)
        .env("UV_PROJECT_ENVIRONMENT", home.join("environment"))
        .env("UV_HTTP_TIMEOUT", "300");
    let _ = progress.send(json!({ "stage": "environment" }));
    follow(environment, &running, &progress, stage_in).await?;

    let mut weights = quiet_command(python_in(&home));
    weights
        .arg("-u")
        .arg(scripts.join("weights.py"))
        .arg(home.join("weights"))
        .env("PYTHONDONTWRITEBYTECODE", "1");
    follow(weights, &running, &progress, stage_in).await?;
    std::fs::write(home.join("version"), VERSION).map_err(|error| error.to_string())
}

fn number_in(request: &Request<'_>, name: &str) -> Option<u32> {
    request.headers().get(name)?.to_str().ok()?.parse().ok()
}

/// Builds a model from the cut-out in the request body. Progress arrives on the channel named in the headers.
#[tauri::command]
pub async fn make_local_model(
    app: AppHandle,
    running: State<'_, Running>,
    webview: tauri::Webview,
    request: Request<'_>,
) -> Result<Response, String> {
    let InvokeBody::Raw(picture) = request.body() else {
        return Err("The cut-out did not arrive as a file.".to_string());
    };
    let splats = number_in(&request, "x-splats").unwrap_or(262_144).clamp(LEAST_SPLATS, MOST_SPLATS);
    let steps = number_in(&request, "x-steps").unwrap_or(50).clamp(8, 100);
    let progress: Channel<Value> = request
        .headers()
        .get("x-progress")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.parse::<tauri::ipc::JavaScriptChannelId>().ok())
        .ok_or_else(|| "There is nowhere to report progress.".to_string())?
        .channel_on(webview);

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
    follow(command, &running, &progress, stage_in).await?;

    let model = std::fs::read(&result).map_err(|error| error.to_string())?;
    let _ = std::fs::remove_file(&image);
    let _ = std::fs::remove_file(&result);
    Ok(Response::new(model))
}

#[tauri::command]
pub fn stop_local_modeller(running: State<'_, Running>) {
    if let Ok(mut current) = running.0.lock() {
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
