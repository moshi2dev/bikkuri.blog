mod callback;
mod oauth;
mod public_api;
pub(crate) use public_api::{public_api_token, require_player_login};

use keyring::{Entry, Error as KeyringError};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use tauri::AppHandle;

const ERROR: &str = "osu! の接続情報を扱えませんでした。";
const CLIENT_ACCOUNT: &str = "osu-oauth";

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OsuProfile {
    pub id: u64,
    pub username: String,
}

#[derive(Deserialize)]
pub(crate) struct OsuConfig {
    client_id: String,
    client_secret: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OsuSession {
    profile: Option<OsuProfile>,
}

fn entry(account: &str) -> Result<Entry, String> {
    Entry::new("bikkuri.blog", account).map_err(|_| ERROR.to_owned())
}

fn profile_key() -> Result<String, String> {
    Ok(format!(
        "osu-profile:{}",
        crate::chatgpt::current_subject()?
    ))
}

fn read<T: DeserializeOwned>(account: &str) -> Result<Option<T>, String> {
    match entry(account)?.get_password() {
        Ok(value) => serde_json::from_str(&value)
            .map(Some)
            .map_err(|_| ERROR.to_owned()),
        Err(KeyringError::NoEntry) => Ok(None),
        Err(_) => Err(ERROR.to_owned()),
    }
}

fn save(account: &str, value: &impl Serialize) -> Result<(), String> {
    entry(account)?
        .set_password(&serde_json::to_string(value).map_err(|_| ERROR)?)
        .map_err(|_| ERROR.to_owned())
}

#[tauri::command]
pub(crate) fn get_osu_session() -> Result<OsuSession, String> {
    Ok(OsuSession {
        profile: read(&profile_key()?)?,
    })
}

#[tauri::command]
pub(crate) fn sign_out_osu() -> Result<(), String> {
    match entry(&profile_key()?)?.delete_credential() {
        Ok(()) | Err(KeyringError::NoEntry) => Ok(()),
        Err(_) => Err(ERROR.to_owned()),
    }
}

#[tauri::command]
pub(crate) async fn begin_osu_sign_in(app: AppHandle) -> Result<OsuProfile, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let owner = profile_key()?;
        let client = read(CLIENT_ACCOUNT)?.ok_or("osu!の接続設定が見つかりません。")?;
        let profile = oauth::sign_in(app, &client)?;
        if profile_key()? != owner {
            return Err(ERROR.to_owned());
        }
        save(&owner, &profile)?;
        Ok(profile)
    })
    .await
    .map_err(|_| ERROR.to_owned())?
}
