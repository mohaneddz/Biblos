//! Tripo turns a picture into a 3D model. Its API refuses calls from web pages, so they are made here.

use reqwest::{multipart, Client, RequestBuilder};
use serde::Serialize;
use serde_json::{json, Value};
use std::time::Duration;

const API: &str = "https://openapi.tripo3d.com/v3";
const MODEL: &str = "v3.5-20261108";
/// The viewer stays smooth at this size, and the file stays small enough to keep.
const FACE_LIMIT: u32 = 100_000;

#[derive(Serialize)]
pub struct TripoTask {
    status: String,
    progress: Option<f64>,
    message: Option<String>,
}

fn client() -> Result<Client, String> {
    Client::builder()
        .user_agent("Biblos/0.9.0")
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|error| error.to_string())
}

/// Tripo wraps every answer as `{ code, data, message }`, and a code other than 0 is a failure.
fn unwrap_answer(status: u16, body: &str) -> Result<Value, String> {
    let answer: Value = serde_json::from_str(body).unwrap_or(Value::Null);
    if (200..300).contains(&status) && answer["code"].as_i64() == Some(0) {
        return Ok(answer["data"].clone());
    }
    let reason = answer["message"].as_str().unwrap_or("no reason given");
    Err(format!("Tripo answered {status}: {reason}"))
}

async fn ask(request: RequestBuilder, api_key: &str) -> Result<Value, String> {
    let response = request
        .bearer_auth(api_key)
        .send()
        .await
        .map_err(|error| error.without_url().to_string())?;
    let status = response.status().as_u16();
    let body = response.text().await.map_err(|error| error.to_string())?;
    unwrap_answer(status, &body)
}

async fn task(api_key: &str, task_id: &str) -> Result<Value, String> {
    let address = format!("{API}/tasks/{}", urlencoding::encode(task_id));
    ask(client()?.get(address), api_key).await
}

#[tauri::command]
pub async fn tripo_balance(api_key: String) -> Result<f64, String> {
    let account = ask(client()?.get(format!("{API}/account/balance")), &api_key).await?;
    account["balance"]
        .as_f64()
        .ok_or_else(|| "Tripo did not report a balance.".to_string())
}

/// Uploads the picture and starts a model. Returns the task to follow.
#[tauri::command]
pub async fn tripo_start(api_key: String, picture: Vec<u8>) -> Result<String, String> {
    let part = multipart::Part::bytes(picture)
        .file_name("animal.png")
        .mime_str("image/png")
        .map_err(|error| error.to_string())?;
    let form = multipart::Form::new().part("file", part);
    let upload = ask(client()?.post(format!("{API}/files")).multipart(form), &api_key).await?;
    let file_token = upload["file_token"]
        .as_str()
        .ok_or_else(|| "Tripo did not accept the picture.".to_string())?;

    let order = json!({ "input": file_token, "model": MODEL, "face_limit": FACE_LIMIT });
    let request = client()?.post(format!("{API}/generation/image-to-model")).json(&order);
    let started = ask(request, &api_key).await?;
    started["task_id"]
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| "Tripo did not start the model.".to_string())
}

#[tauri::command]
pub async fn tripo_task(api_key: String, task_id: String) -> Result<TripoTask, String> {
    let found = task(&api_key, &task_id).await?;
    Ok(TripoTask {
        status: found["status"].as_str().unwrap_or("unknown").to_string(),
        progress: found["progress"].as_f64(),
        message: found["error_message"].as_str().map(str::to_string),
    })
}

/// Downloads a finished model. The address comes from Tripo, never from the page.
#[tauri::command]
pub async fn tripo_model(api_key: String, task_id: String) -> Result<tauri::ipc::Response, String> {
    let found = task(&api_key, &task_id).await?;
    let address = found["output"]["model_url"]
        .as_str()
        .filter(|address| address.starts_with("https://"))
        .ok_or_else(|| "Tripo returned no model.".to_string())?;
    let response = client()?
        .get(address)
        .send()
        .await
        .and_then(|response| response.error_for_status())
        .map_err(|error| error.without_url().to_string())?;
    let bytes = response.bytes().await.map_err(|error| error.without_url().to_string())?;
    Ok(tauri::ipc::Response::new(bytes.to_vec()))
}

#[cfg(test)]
mod tests {
    use super::unwrap_answer;

    #[test]
    fn reads_the_data_of_a_good_answer() {
        let data = unwrap_answer(200, r#"{"code":0,"data":{"task_id":"abc"}}"#).unwrap();
        assert_eq!(data["task_id"], "abc");
    }

    #[test]
    fn keeps_the_status_and_reason_of_a_refusal() {
        let refused = unwrap_answer(401, r#"{"code":1002,"message":"Authentication failed"}"#);
        assert_eq!(refused.unwrap_err(), "Tripo answered 401: Authentication failed");
        assert!(unwrap_answer(200, r#"{"code":2010,"message":"Not enough credit"}"#).is_err());
        assert!(unwrap_answer(502, "<html>").is_err());
    }
}
