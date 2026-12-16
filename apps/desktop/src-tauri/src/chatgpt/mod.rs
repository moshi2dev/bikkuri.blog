mod credentials;
mod oauth;
pub(crate) mod responses;
pub(crate) mod validation;

use serde::Serialize;
use tauri::{AppHandle, Emitter, State};

use credentials::{delete_credential, read_credential, revoke_credential};
use oauth::OAuthState;
use validation::{validate_messages, validate_model, ChatMessage};

pub const ERROR_REQUEST_FAILED: &str = "REQUEST_FAILED";
pub const ERROR_MODEL_LIST_FAILED: &str = "MODEL_LIST_FAILED";
pub const ERROR_RESPONSE_FAILED: &str = "RESPONSE_FAILED";
pub const ERROR_PROMPT_ACCESS_REQUIRED: &str = "PROMPT_ACCESS_REQUIRED";
pub const ERROR_CREDENTIAL_REFRESH_FAILED: &str = "CREDENTIAL_REFRESH_FAILED";
pub const ERROR_INVALID_MESSAGE: &str = "INVALID_MESSAGE";
pub const ERROR_CONVERSATION_TOO_LONG: &str = "CONVERSATION_TOO_LONG";
pub const ERROR_MESSAGE_COUNT_INVALID: &str = "MESSAGE_COUNT_INVALID";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Session {
    connected: bool,
    email: Option<String>,
    can_run_prompts: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SignOutResult {
    remote_revocation_confirmed: bool,
}

#[tauri::command]
fn get_session() -> Result<Session, String> {
    let credential = read_credential()?;
    Ok(match credential {
        Some(credential) => Session {
            connected: true,
            can_run_prompts: credentials::has_prompt_access(&credential),
            email: credential.email,
        },
        None => Session {
            connected: false,
            email: None,
            can_run_prompts: false,
        },
    })
}

#[tauri::command]
async fn begin_sign_in(app: AppHandle, state: State<'_, OAuthState>) -> Result<String, String> {
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || oauth::start_sign_in(app, state))
        .await
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())?
}

#[tauri::command]
async fn sign_out() -> Result<SignOutResult, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let credential = read_credential()?;
        let remote_revocation_confirmed = match credential.as_ref() {
            Some(credential) => revoke_credential(credential),
            None => true,
        };
        delete_credential()?;
        Ok(SignOutResult {
            remote_revocation_confirmed,
        })
    })
    .await
    .map_err(|_| ERROR_REQUEST_FAILED.to_owned())?
}

#[tauri::command]
async fn list_models() -> Result<Vec<responses::Model>, String> {
    responses::list_models().await
}

#[tauri::command]
async fn get_chatgpt_avatar() -> Result<Option<String>, String> {
    let credential = tauri::async_runtime::spawn_blocking(credentials::get_usable_credential)
        .await
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())??;
    let client = reqwest_13::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .redirect(reqwest_13::redirect::Policy::none())
        .build()
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())?;
    let response = client
        .get("https://auth.openai.com/api/accounts/oauth/userinfo")
        .header(reqwest_13::header::ACCEPT, "application/json")
        .bearer_auth(credential.access_token)
        .send()
        .await
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())?;
    if !response.status().is_success() {
        return Err(ERROR_REQUEST_FAILED.to_owned());
    }
    let profile: serde_json::Value = response
        .json()
        .await
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())?;
    if profile.get("sub").and_then(serde_json::Value::as_str) != Some(&credential.subject) {
        return Err(ERROR_REQUEST_FAILED.to_owned());
    }
    let Some(picture) = profile.get("picture").and_then(serde_json::Value::as_str) else {
        return Ok(None);
    };
    let Ok(url) = url::Url::parse(picture) else {
        return Ok(None);
    };
    if url.scheme() == "https" && url.username().is_empty() && url.password().is_none() {
        Ok(Some(picture.to_owned()))
    } else {
        Ok(None)
    }
}

#[tauri::command]
async fn run_prompt(
    model: String,
    messages: Vec<ChatMessage>,
    web_search: bool,
) -> Result<responses::ChatResponse, String> {
    validate_model(&model)?;
    let messages = validate_messages(messages)?;
    responses::run_prompt(model, messages, web_search).await
}

#[tauri::command]
async fn run_prompt_with_progress(
    app: AppHandle,
    request_id: String,
    model: String,
    messages: Vec<ChatMessage>,
    web_search: bool,
) -> Result<responses::ChatResponse, String> {
    if request_id.is_empty() || request_id.len() > 128 {
        return Err(ERROR_REQUEST_FAILED.to_owned());
    }
    validate_model(&model)?;
    let messages = validate_messages(messages)?;
    responses::run_prompt_with_delta(model, messages, web_search, |delta| {
        let _ = app.emit(
            "chatgpt-response-delta",
            serde_json::json!({ "requestId": request_id, "delta": delta }),
        );
    })
    .await
}

pub fn register_commands(builder: tauri::Builder<tauri::Wry>) -> tauri::Builder<tauri::Wry> {
    builder
        .manage(OAuthState::default())
        .manage(crate::osu::OsuState::default())
        .manage(crate::playback::PlaybackState::default())
        .invoke_handler(tauri::generate_handler![
            get_session,
            begin_sign_in,
            sign_out,
            list_models,
            get_chatgpt_avatar,
            run_prompt,
            run_prompt_with_progress,
            crate::osu::get_osu_session,
            crate::osu::set_osu_oauth_config,
            crate::osu::sign_out_osu,
            crate::osu::begin_osu_sign_in,
            crate::article::generate_article,
            crate::article::cancel_article_generation,
            crate::playlist::select_playlist,
            crate::media::load_track_media
        ])
}
