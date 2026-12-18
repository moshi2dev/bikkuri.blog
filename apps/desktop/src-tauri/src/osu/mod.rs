mod callback;
mod oauth;
mod public_api;
mod sign_in_state;
pub(crate) use public_api::{public_api_token, require_player_login};
pub(crate) use sign_in_state::OsuSignInState;

use keyring::{Entry, Error as KeyringError};
use serde::{Deserialize, Serialize};
use tauri::AppHandle;

const ERROR: &str = "osu! の接続情報を扱えませんでした。";
static SESSION_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OsuProfile {
    pub id: u64,
    pub username: String,
}

#[derive(Serialize, Deserialize)]
struct Credentials {
    profile: OsuProfile,
    tokens: public_api::Tokens,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OsuSession {
    profile: Option<OsuProfile>,
}

fn entry(account: &str) -> Result<Entry, String> {
    Entry::new("bikkuri.blog", account).map_err(|_| ERROR.to_owned())
}

fn session_key() -> Result<String, String> {
    Ok(format!(
        "osu-session:{}:{}",
        public_api::AUTH_URL,
        crate::chatgpt::current_subject()?
    ))
}

fn read(account: &str) -> Result<Option<Credentials>, String> {
    match entry(account)?.get_secret() {
        Ok(value) => serde_json::from_slice(&value)
            .map(Some)
            .map_err(|_| ERROR.to_owned()),
        Err(KeyringError::NoEntry) => Ok(None),
        Err(_) => Err(ERROR.to_owned()),
    }
}

fn save(account: &str, value: &Credentials) -> Result<(), String> {
    entry(account)?
        .set_secret(&serde_json::to_vec(value).map_err(|_| ERROR)?)
        .map_err(|_| ERROR.to_owned())
}

#[tauri::command]
pub(crate) fn get_osu_session() -> Result<OsuSession, String> {
    Ok(OsuSession {
        profile: read(&session_key()?)?.map(|session| session.profile),
    })
}

#[tauri::command]
pub(crate) fn sign_out_osu() -> Result<(), String> {
    let _lock = SESSION_LOCK.lock().map_err(|_| ERROR)?;
    clear(&session_key()?)
}

fn clear(owner: &str) -> Result<(), String> {
    match entry(owner)?.delete_credential() {
        Ok(()) | Err(KeyringError::NoEntry) => Ok(()),
        Err(_) => Err(ERROR.to_owned()),
    }
}

#[tauri::command]
pub(crate) async fn begin_osu_sign_in(
    app: AppHandle,
    state: tauri::State<'_, OsuSignInState>,
) -> Result<OsuProfile, String> {
    let attempt = state.start()?;
    tauri::async_runtime::spawn_blocking(move || {
        let owner = session_key()?;
        oauth::sign_in(app, &attempt, |session| {
            let _lock = SESSION_LOCK.lock().map_err(|_| ERROR)?;
            if session_key()? != owner {
                return Err(ERROR.to_owned());
            }
            save(&owner, session)
        })
    })
    .await
    .map_err(|_| ERROR.to_owned())?
}

#[tauri::command]
pub(crate) fn cancel_osu_sign_in(
    state: tauri::State<'_, OsuSignInState>,
) -> Result<(), &'static str> {
    state.cancel()
}
