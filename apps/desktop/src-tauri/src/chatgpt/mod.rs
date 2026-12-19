mod credentials;
mod oauth;
mod responses;
mod validation;

pub(crate) use responses::run_playlist_prompt;

use serde::Serialize;
use tauri::{AppHandle, State};

use credentials::{
    delete_credential, read_credential, read_session_cache, revoke_credential, write_session_cache,
    SessionCache,
};
pub(crate) use oauth::OAuthState;
use validation::{validate_messages, ChatMessage};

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
pub(crate) struct Session {
    connected: bool,
    email: Option<String>,
    can_run_prompts: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SignOutResult {
    remote_revocation_confirmed: bool,
}

#[tauri::command]
pub(crate) fn get_session(app: AppHandle) -> Result<Session, String> {
    let cache = read_session_cache(&app)?.unwrap_or(SessionCache {
        connected: false,
        email: None,
        can_run_prompts: false,
    });
    Ok(Session {
        connected: cache.connected,
        can_run_prompts: cache.can_run_prompts,
        email: cache.email,
    })
}

#[tauri::command]
pub(crate) async fn begin_sign_in(
    app: AppHandle,
    state: State<'_, OAuthState>,
) -> Result<String, String> {
    let state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || oauth::start_sign_in(app, state))
        .await
        .map_err(|_| ERROR_REQUEST_FAILED.to_owned())?
}

#[tauri::command]
pub(crate) async fn sign_out(app: AppHandle) -> Result<SignOutResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let credential = read_credential()?;
        let remote_revocation_confirmed = match credential.as_ref() {
            Some(credential) => revoke_credential(credential),
            None => true,
        };
        delete_credential()?;
        write_session_cache(
            &app,
            &SessionCache {
                connected: false,
                email: None,
                can_run_prompts: false,
            },
        )?;
        Ok(SignOutResult {
            remote_revocation_confirmed,
        })
    })
    .await
    .map_err(|_| ERROR_REQUEST_FAILED.to_owned())?
}

#[tauri::command]
pub(crate) async fn list_models() -> Result<Vec<responses::Model>, String> {
    responses::list_models().await
}

#[tauri::command]
pub(crate) async fn run_prompt(
    model: String,
    messages: Vec<ChatMessage>,
    web_search: bool,
    article: bool,
    on_delta: tauri::ipc::Channel<String>,
) -> Result<responses::ChatResponse, String> {
    if model.is_empty() || model.encode_utf16().count() > 200 {
        return Err(ERROR_REQUEST_FAILED.to_owned());
    }
    let messages = validate_messages(messages)?;
    responses::run_prompt(model, messages, web_search, article, on_delta).await
}

pub(crate) fn current_subject() -> Result<String, String> {
    read_credential()?
        .map(|credential| credential.subject)
        .ok_or_else(|| ERROR_REQUEST_FAILED.to_owned())
}
