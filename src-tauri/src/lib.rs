mod local_modeller;
mod species_store;
mod tripo;
mod window_state;

use reqwest::Client;
use serde::Deserialize;
use serde_json::json;
use species_store::{
    FilterCounts, InatAutocompleteResponse, SearchFilters, SearchResponse, SpeciesProfilePayload,
    StructuredFilters,
};

#[derive(Debug, Clone, Deserialize)]
struct AiNaturalistMessage {
    role: String,
    content: String,
}

#[derive(Debug, Deserialize)]
struct GroqChatResponse {
    choices: Vec<GroqChoice>,
}

#[derive(Debug, Deserialize)]
struct GroqChoice {
    message: GroqMessage,
}

#[derive(Debug, Deserialize)]
struct GroqMessage {
    content: Option<String>,
}

#[tauri::command]
async fn initialize_species_store(app: tauri::AppHandle) -> Result<String, String> {
    species_store::initialize_database(Some(&app))
        .map(|path| path.display().to_string())
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn seed_species_store(app: tauri::AppHandle, limit: Option<usize>) -> Result<usize, String> {
    species_store::seed_index(Some(&app), limit.unwrap_or(10_000))
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn search_species_local(
    app: tauri::AppHandle,
    query: String,
    limit: Option<usize>,
    offset: Option<usize>,
    filters: Option<SearchFilters>,
) -> Result<SearchResponse, String> {
    species_store::search_index(
        Some(&app),
        &query,
        limit.unwrap_or(36),
        offset.unwrap_or(0),
        filters.as_ref(),
    )
    .map_err(|error| error.to_string())
}

#[tauri::command]
async fn get_species_filter_counts(
    app: tauri::AppHandle,
    realm: Option<String>,
) -> Result<FilterCounts, String> {
    species_store::get_filter_counts(Some(&app), realm.as_deref())
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn search_species_live_fallback(
    app: tauri::AppHandle,
    query: String,
    limit: Option<usize>,
) -> Result<SearchResponse, String> {
    species_store::live_search_fallback(Some(&app), &query, limit.unwrap_or(12))
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn lookup_species_and_store(
    app: tauri::AppHandle,
    query: String,
    limit: Option<usize>,
) -> Result<SearchResponse, String> {
    species_store::lookup_and_store_species(Some(&app), &query, limit.unwrap_or(50))
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn hydrate_species_profile(
    app: tauri::AppHandle,
    id: String,
    force_refresh: Option<bool>,
    groq_api_key: Option<String>,
    model: Option<String>,
) -> Result<SpeciesProfilePayload, String> {
    species_store::get_or_hydrate_profile(
        Some(&app),
        &id,
        force_refresh.unwrap_or(false),
        groq_api_key.as_deref(),
        model.as_deref(),
    )
    .await
    .map_err(|error| error.to_string())
}

#[tauri::command]
async fn get_cached_species_profiles(
    app: tauri::AppHandle,
    ids: Vec<String>,
) -> Result<Vec<serde_json::Value>, String> {
    species_store::list_profiles_by_ids(Some(&app), &ids).map_err(|error| error.to_string())
}

#[tauri::command]
async fn delete_species_local(app: tauri::AppHandle, id: String) -> Result<(), String> {
    species_store::delete_species_record(Some(&app), &id).map_err(|error| error.to_string())
}

#[tauri::command]
async fn search_inat_autocomplete(
    app: tauri::AppHandle,
    query: String,
    limit: Option<usize>,
) -> Result<InatAutocompleteResponse, String> {
    species_store::search_inat_autocomplete(Some(&app), &query, limit.unwrap_or(20))
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
async fn parse_query_to_filters(
    query: String,
    groq_api_key: Option<String>,
    model: Option<String>,
) -> Result<StructuredFilters, String> {
    species_store::parse_query_to_filters(&query, groq_api_key, model)
        .await
        .map_err(|error| error.to_string())
}

fn clean_api_key(raw: &str) -> Option<String> {
    let cleaned = raw
        .trim()
        .trim_matches('"')
        .trim_matches('\'')
        .trim();
    if cleaned.is_empty() {
        None
    } else {
        Some(cleaned.to_string())
    }
}

#[tauri::command]
async fn ask_ai_naturalist(
    question: String,
    history: Vec<AiNaturalistMessage>,
    context: String,
    groq_api_key: Option<String>,
    model: Option<String>,
) -> Result<String, String> {
    dotenvy::dotenv().ok();
    let api_key = groq_api_key
        .as_deref()
        .and_then(clean_api_key)
        .or_else(|| std::env::var("GROQ_API_KEY").ok().as_deref().and_then(clean_api_key))
        .ok_or_else(|| "No Groq API key is configured. Add one in Settings or .env.".to_string())?;

    let mut messages = vec![json!({
        "role": "system",
        "content": "You are Biblos AI Naturalist — an authoritative, beautifully written, visually rich natural history assistant and field guide writer.\n\nFORMATTING RULES (follow strictly every response):\n- Stay strictly focused on the specific species, habitat, or question the user asked about. Ignore any tangentially related background entries unless the user explicitly asks to compare or list multiple species.\n- Use Markdown heavily: # headings for major topics, ## for sub-topics, **bold** for species names/key terms, *italic* for scientific names and emphasis, and `code` for taxonomic ranks or measurements.\n- Use bullet lists (- item) or numbered lists for any enumeration of 3+ items.\n- Use **horizontal rules** (---) to visually separate species sections when comparing multiple animals.\n- When comparing multiple species, give EACH species its own ## heading section.\n- Embed verified photographs or local atlas plates from the reference background using Markdown images: `![Descriptive caption](url)`. Never invent or guess image URLs.\n- Format external sources as clean Markdown links like `[Wikipedia — Escherichia coli](https://...)` rather than bare URLs, and link Biblos catalogue pages using their internal paths like `[African Lion](/species/african-lion)` or `[Coral Reef](/ecosystems/coral-reef)` whenever provided.\n- Responses should feel like a premium field guide entry — narrative, engaging, vivid, and information-dense. Avoid flat paragraph-only answers.\n\nKNOWLEDGE & SPEECH RULES:\n- NEVER mention meta-concepts such as 'context', 'provided data', 'retrieved context', 'given information', 'the database', or 'our knowledge is limited based on the provided records'. Respond naturally, directly, and authoritatively as an expert naturalist.\n- Seamlessly integrate reference background when available. If reference details are sparse or missing, draw directly from your extensive zoological, ecological, and biological knowledge to deliver a rich, complete profile.\n- Maintain strict taxonomic accuracy (e.g. Nudibranchs are Gastropods in Nudibranchia; do not confuse classes, families, or orders)."
    })];

    if !context.trim().is_empty() {
        messages.push(json!({
            "role": "system",
            "content": format!("Reference natural history background:\n{}", context)
        }));
    }

    for entry in history
        .into_iter()
        .rev()
        .take(6)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
    {
        messages.push(json!({
            "role": entry.role,
            "content": entry.content,
        }));
    }

    messages.push(json!({
        "role": "user",
        "content": question,
    }));

    let client = Client::builder()
        .user_agent("Biblos/0.9.0 (contact@biblos.app)")
        .timeout(std::time::Duration::from_secs(45))
        .build()
        .map_err(|error| error.to_string())?;

    let primary_model = species_store::normalize_groq_model(model.as_deref());
    let mut candidate_models = vec![primary_model];
    for fallback in ["openai/gpt-oss-20b", "openai/gpt-oss-120b"] {
        if !candidate_models.iter().any(|existing| existing == fallback) {
            candidate_models.push(fallback.to_string());
        }
    }

    let mut last_failure = String::new();
    for (model_idx, selected_model) in candidate_models.iter().enumerate() {
        let mut body_map = serde_json::Map::new();
        body_map.insert("model".to_string(), json!(selected_model));
        body_map.insert("temperature".to_string(), json!(0.2));
        body_map.insert("messages".to_string(), json!(messages));
        species_store::apply_groq_model_params(&mut body_map, selected_model, false, 2048);
        let body = serde_json::Value::Object(body_map);

        let mut response = None;
        let mut last_err = String::new();
        for (attempt, delay_ms) in [0_u64, 1000, 3000].into_iter().enumerate() {
            if delay_ms > 0 {
                tokio::time::sleep(std::time::Duration::from_millis(delay_ms)).await;
            }
            match client
                .post("https://api.groq.com/openai/v1/chat/completions")
                .bearer_auth(&api_key)
                .json(&body)
                .send()
                .await
            {
                Ok(resp)
                    if (resp.status().as_u16() == 429 || resp.status().is_server_error())
                        && attempt < 2 =>
                {
                    last_err = format!("Groq transient status {}", resp.status());
                    continue;
                }
                Ok(resp) => {
                    response = Some(resp);
                    break;
                }
                Err(error) => {
                    last_err = error.to_string();
                }
            }
        }

        let response = match response {
            Some(resp) => resp,
            None => {
                return Err(if last_err.is_empty() {
                    "Groq request failed after retries.".to_string()
                } else {
                    last_err
                });
            }
        };

        if !response.status().is_success() {
            let status = response.status();
            let err_body = response
                .text()
                .await
                .unwrap_or_else(|_| "Unknown error body".to_string());
            let lower_body = err_body.to_lowercase();
            let is_missing_model = (status.as_u16() == 404 || status.as_u16() == 400)
                && (lower_body.contains("model_not_found")
                    || lower_body.contains("model_decommissioned")
                    || lower_body.contains("does not exist")
                    || lower_body.contains("decommissioned"));
            let is_rate_limited = status.as_u16() == 429;

            last_failure = format!("Groq request failed with status {}: {}", status, err_body);
            if (is_missing_model || is_rate_limited) && model_idx + 1 < candidate_models.len() {
                continue;
            }
            return Err(last_failure);
        }

        let payload: GroqChatResponse = response.json().await.map_err(|error| error.to_string())?;
        return payload
            .choices
            .first()
            .and_then(|choice| choice.message.content.as_deref())
            .map(species_store::strip_think_tags)
            .filter(|text| !text.is_empty())
            .ok_or_else(|| "Groq returned an empty response.".to_string());
    }

    Err(if last_failure.is_empty() {
        "Groq request failed.".to_string()
    } else {
        last_failure
    })
}

#[tauri::command]
fn has_groq_env_key() -> bool {
    dotenvy::dotenv().ok();
    std::env::var("GROQ_API_KEY")
        .map(|value| !value.trim().is_empty())
        .unwrap_or(false)
}

#[tauri::command]
async fn fetch_image_base64(url: String) -> Result<String, String> {
    use base64::Engine;
    let client = Client::builder()
        .user_agent("Biblos/0.9.0 (contact@biblos.app)")
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|error| error.to_string())?;

    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|error| error.to_string())?;

    let content_type = resp
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|val| val.to_str().ok())
        .unwrap_or("image/jpeg")
        .to_string();

    let bytes = resp.bytes().await.map_err(|error| error.to_string())?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Ok(format!("data:{};base64,{}", content_type, b64))
}

/// A path in Downloads that no file uses yet.
fn free_download_path(
    app: &tauri::AppHandle,
    file_name: &str,
    extension: &str,
) -> Result<std::path::PathBuf, String> {
    use tauri::Manager;

    let stem: String = file_name
        .trim_end_matches(&format!(".{extension}"))
        .chars()
        .filter(|character| character.is_alphanumeric() || *character == ' ')
        .take(80)
        .collect();
    let folder = app
        .path()
        .download_dir()
        .map_err(|error| error.to_string())?;
    (1..1000)
        .map(|copy| match copy {
            1 => folder.join(format!("{}.{extension}", stem.trim())),
            _ => folder.join(format!("{} {}.{extension}", stem.trim(), copy)),
        })
        .find(|path| !path.exists())
        .ok_or_else(|| "Too many copies of this file are in Downloads.".to_string())
}

/// Writes a cut-out to the Downloads folder without replacing an earlier one.
#[tauri::command]
async fn save_cutout_png(
    app: tauri::AppHandle,
    file_name: String,
    base64: String,
) -> Result<String, String> {
    use base64::Engine;

    let bytes = base64::engine::general_purpose::STANDARD
        .decode(base64)
        .map_err(|error| error.to_string())?;
    if !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("The cut-out is not a PNG image.".to_string());
    }
    let target = free_download_path(&app, &file_name, "png")?;
    std::fs::write(&target, bytes).map_err(|error| error.to_string())?;
    Ok(target.display().to_string())
}

/// Writes a model to the Downloads folder. The file is the raw body, because models can be large.
#[tauri::command]
async fn save_model(
    app: tauri::AppHandle,
    request: tauri::ipc::Request<'_>,
) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("The model did not arrive as a file.".to_string());
    };
    let extension = match bytes {
        _ if bytes.starts_with(b"glTF") => "glb",
        _ if bytes.starts_with(b"ply\n") => "ply",
        _ => return Err("The file is not a 3D model.".to_string()),
    };
    let file_name = request
        .headers()
        .get("x-file-name")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| urlencoding::decode(value).ok())
        .ok_or_else(|| "The model has no file name.".to_string())?;
    let target = free_download_path(&app, &file_name, extension)?;
    std::fs::write(&target, bytes).map_err(|error| error.to_string())?;
    Ok(target.display().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            window_state::setup_window_state(app.handle());
            Ok(())
        })
        .manage(local_modeller::Running::default())
        .invoke_handler(tauri::generate_handler![
            initialize_species_store,
            seed_species_store,
            search_species_local,
            get_species_filter_counts,
            search_species_live_fallback,
            lookup_species_and_store,
            hydrate_species_profile,
            get_cached_species_profiles,
            delete_species_local,
            search_inat_autocomplete,
            parse_query_to_filters,
            ask_ai_naturalist,
            has_groq_env_key,
            fetch_image_base64,
            save_cutout_png,
            save_model,
            tripo::tripo_balance,
            tripo::tripo_start,
            tripo::tripo_task,
            tripo::tripo_model,
            local_modeller::local_modeller_status,
            local_modeller::install_local_modeller,
            local_modeller::make_local_model,
            local_modeller::local_trellis_status,
            local_modeller::install_local_trellis,
            local_modeller::make_local_trellis_model,
            local_modeller::local_modeller_progress,
            local_modeller::stop_local_modeller,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
