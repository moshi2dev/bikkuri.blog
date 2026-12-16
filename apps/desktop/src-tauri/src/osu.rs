use std::{
    collections::HashMap,
    net::TcpListener,
    sync::{Arc, Mutex},
    thread,
    time::Duration,
};

use keyring::{Entry, Error as KeyringError};
use openidconnect::PkceCodeChallenge;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};
use tiny_http::{Header, Method, Response, Server};
use url::Url;
use uuid::Uuid;

const CALLBACK_PORT: u16 = 5180;
const CLIENT_SERVICE: &str = "bikkuri.blog";
const CLIENT_ACCOUNT: &str = "osu-oauth";
const PROFILE_ACCOUNT: &str = "osu-profile";

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OsuProfile {
    pub id: u64,
    pub username: String,
    pub avatar_url: Option<String>,
}

#[derive(Deserialize, Serialize)]
struct OsuConfig {
    client_id: String,
    client_secret: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct OsuSession {
    available: bool,
    profile: Option<OsuProfile>,
}

#[derive(Clone, Default)]
pub struct OsuState {
    pending: Arc<Mutex<HashMap<String, String>>>,
}

fn entry(account: &str) -> Result<Entry, String> {
    Entry::new(CLIENT_SERVICE, account).map_err(|_| "REQUEST_FAILED".to_owned())
}

fn read_config() -> Result<Option<OsuConfig>, String> {
    match entry(CLIENT_ACCOUNT)?.get_password() {
        Ok(value) => serde_json::from_str(&value)
            .map(Some)
            .map_err(|_| "REQUEST_FAILED".to_owned()),
        Err(KeyringError::NoEntry) => Ok(None),
        Err(_) => Err("REQUEST_FAILED".to_owned()),
    }
}

pub(crate) async fn public_api_token() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let config = read_config()?.ok_or_else(|| "OSU_NOT_CONFIGURED".to_owned())?;
        let client = reqwest::blocking::Client::builder()
            .timeout(Duration::from_secs(10))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|_| "REQUEST_FAILED".to_owned())?;
        let token: serde_json::Value = client
            .post("https://osu.ppy.sh/oauth/token")
            .form(&[
                ("client_id", config.client_id),
                ("client_secret", config.client_secret),
                ("grant_type", "client_credentials".to_owned()),
                ("scope", "public".to_owned()),
            ])
            .send()
            .map_err(|_| "REQUEST_FAILED".to_owned())?
            .error_for_status()
            .map_err(|_| "REQUEST_FAILED".to_owned())?
            .json()
            .map_err(|_| "REQUEST_FAILED".to_owned())?;
        token
            .get("access_token")
            .and_then(serde_json::Value::as_str)
            .filter(|value| !value.is_empty())
            .map(str::to_owned)
            .ok_or_else(|| "REQUEST_FAILED".to_owned())
    })
    .await
    .map_err(|_| "REQUEST_FAILED".to_owned())?
}

fn read_profile() -> Result<Option<OsuProfile>, String> {
    match entry(PROFILE_ACCOUNT)?.get_password() {
        Ok(value) => serde_json::from_str(&value)
            .map(Some)
            .map_err(|_| "REQUEST_FAILED".to_owned()),
        Err(KeyringError::NoEntry) => Ok(None),
        Err(_) => Err("REQUEST_FAILED".to_owned()),
    }
}

fn write_profile(profile: &OsuProfile) -> Result<(), String> {
    let value = serde_json::to_string(profile).map_err(|_| "REQUEST_FAILED".to_owned())?;
    entry(PROFILE_ACCOUNT)?
        .set_password(&value)
        .map_err(|_| "REQUEST_FAILED".to_owned())
}

#[tauri::command]
pub(crate) fn get_osu_session() -> Result<OsuSession, String> {
    Ok(OsuSession {
        available: read_config()?.is_some(),
        profile: read_profile()?,
    })
}

#[tauri::command]
pub(crate) fn set_osu_oauth_config(client_id: String, client_secret: String) -> Result<(), String> {
    let client_id = client_id.trim();
    let client_secret = client_secret.trim();
    if client_id.is_empty()
        || client_id.len() > 32
        || !client_id.bytes().all(|byte| byte.is_ascii_digit())
        || client_secret.is_empty()
        || client_secret.len() > 512
    {
        return Err("INVALID_OSU_CONFIG".to_owned());
    }
    let config = OsuConfig {
        client_id: client_id.to_owned(),
        client_secret: client_secret.to_owned(),
    };
    let value = serde_json::to_string(&config).map_err(|_| "REQUEST_FAILED".to_owned())?;
    entry(CLIENT_ACCOUNT)?
        .set_password(&value)
        .map_err(|_| "REQUEST_FAILED".to_owned())
}

#[tauri::command]
pub(crate) fn sign_out_osu() -> Result<(), String> {
    match entry(PROFILE_ACCOUNT)?.delete_credential() {
        Ok(()) | Err(KeyringError::NoEntry) => Ok(()),
        Err(_) => Err("REQUEST_FAILED".to_owned()),
    }
}

#[tauri::command]
pub(crate) fn begin_osu_sign_in(
    app: AppHandle,
    state: State<'_, OsuState>,
) -> Result<String, String> {
    let config = read_config()?.ok_or_else(|| "OSU_NOT_CONFIGURED".to_owned())?;
    let listener = TcpListener::bind(("127.0.0.1", CALLBACK_PORT))
        .map_err(|_| "OSU_CALLBACK_PORT_IN_USE".to_owned())?;
    let server = Server::from_listener(listener, None).map_err(|_| "REQUEST_FAILED".to_owned())?;
    let redirect_uri = format!("http://localhost:{CALLBACK_PORT}/auth/osu/callback");
    let state_value = Uuid::new_v4().to_string();
    let (challenge, verifier) = PkceCodeChallenge::new_random_sha256();
    let mut authorization = Url::parse("https://osu.ppy.sh/oauth/authorize")
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    authorization
        .query_pairs_mut()
        .append_pair("client_id", &config.client_id)
        .append_pair("redirect_uri", &redirect_uri)
        .append_pair("response_type", "code")
        .append_pair("scope", "identify")
        .append_pair("state", &state_value)
        .append_pair("code_challenge", challenge.as_str())
        .append_pair("code_challenge_method", "S256");

    {
        let mut pending = state
            .pending
            .lock()
            .map_err(|_| "REQUEST_FAILED".to_owned())?;
        pending.clear();
        pending.insert(state_value.clone(), verifier.secret().clone());
    }

    let callback_state = state.inner().clone();
    thread::Builder::new()
        .name("bikkuri-osu-callback".to_owned())
        .spawn(move || {
            accept_callback(
                server,
                config,
                redirect_uri,
                state_value,
                app,
                callback_state,
            )
        })
        .map_err(|_| "REQUEST_FAILED".to_owned())?;

    Ok(authorization.into())
}

fn accept_callback(
    server: Server,
    config: OsuConfig,
    redirect_uri: String,
    expected_state: String,
    app: AppHandle,
    state: OsuState,
) {
    let Some(request) = server.recv_timeout(Duration::from_secs(600)).ok().flatten() else {
        return;
    };
    let status = process_callback(&request, &config, &redirect_uri, &expected_state, &state);
    let _ = request.respond(callback_response(status));
    let _ = app.emit("osu-auth-result", serde_json::json!({ "status": status }));
}

fn process_callback(
    request: &tiny_http::Request,
    config: &OsuConfig,
    redirect_uri: &str,
    expected_state: &str,
    state: &OsuState,
) -> &'static str {
    let host = request
        .headers()
        .iter()
        .find(|header| header.field.equiv("Host"))
        .map(|header| header.value.as_str());
    if request.method() != &Method::Get
        || host != Some(format!("localhost:{CALLBACK_PORT}").as_str())
    {
        return "invalid_callback";
    }
    let Ok(url) = Url::parse(&format!(
        "http://localhost:{CALLBACK_PORT}{}",
        request.url()
    )) else {
        return "invalid_callback";
    };
    if url.path() != "/auth/osu/callback" {
        return "invalid_callback";
    }
    let params: HashMap<String, String> = url.query_pairs().into_owned().collect();
    if params.get("state").map(String::as_str) != Some(expected_state) {
        return "invalid_state";
    }
    let verifier = match state.pending.lock() {
        Ok(mut pending) => pending.remove(expected_state),
        Err(_) => None,
    };
    let Some(verifier) = verifier else {
        return "invalid_state";
    };
    if params.contains_key("error") {
        return "denied";
    }
    let Some(code) = params.get("code") else {
        return "sign_in_failed";
    };
    match exchange_code(config, redirect_uri, code, &verifier) {
        Ok(profile) if write_profile(&profile).is_ok() => "connected",
        _ => "sign_in_failed",
    }
}

fn exchange_code(
    config: &OsuConfig,
    redirect_uri: &str,
    code: &str,
    verifier: &str,
) -> Result<OsuProfile, String> {
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(10))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    let token: serde_json::Value = client
        .post("https://osu.ppy.sh/oauth/token")
        .header(reqwest::header::ACCEPT, "application/json")
        .form(&[
            ("client_id", config.client_id.as_str()),
            ("client_secret", config.client_secret.as_str()),
            ("grant_type", "authorization_code"),
            ("redirect_uri", redirect_uri),
            ("code", code),
            ("code_verifier", verifier),
        ])
        .send()
        .map_err(|_| "REQUEST_FAILED".to_owned())?
        .error_for_status()
        .map_err(|_| "REQUEST_FAILED".to_owned())?
        .json()
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    let token = token
        .get("access_token")
        .and_then(serde_json::Value::as_str)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| "REQUEST_FAILED".to_owned())?;
    let profile: serde_json::Value = client
        .get("https://osu.ppy.sh/api/v2/me")
        .header(reqwest::header::ACCEPT, "application/json")
        .bearer_auth(token)
        .send()
        .map_err(|_| "REQUEST_FAILED".to_owned())?
        .error_for_status()
        .map_err(|_| "REQUEST_FAILED".to_owned())?
        .json()
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    let id = profile
        .get("id")
        .and_then(serde_json::Value::as_u64)
        .ok_or_else(|| "REQUEST_FAILED".to_owned())?;
    let username = profile
        .get("username")
        .and_then(serde_json::Value::as_str)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| "REQUEST_FAILED".to_owned())?;
    let avatar_url = profile
        .get("avatar_url")
        .and_then(serde_json::Value::as_str)
        .filter(|value| value.starts_with("https://"))
        .map(str::to_owned);
    Ok(OsuProfile {
        id,
        username: username.to_owned(),
        avatar_url,
    })
}

fn callback_response(status: &str) -> Response<std::io::Cursor<Vec<u8>>> {
    let message = match status {
        "connected" => "osu! に接続しました。アプリに戻ってください。",
        "denied" => "osu! への接続が許可されませんでした。アプリに戻ってください。",
        _ => "認証に失敗しました。アプリに戻って再試行してください。",
    };
    Response::from_string(format!(
        "<!doctype html><html lang=ja><meta charset=utf-8><title>bikkuri.blog</title><p>{message}</p>"
    ))
    .with_header(Header::from_bytes("Content-Type", "text/html; charset=utf-8").unwrap())
    .with_header(Header::from_bytes("Cache-Control", "no-store").unwrap())
    .with_header(Header::from_bytes("Referrer-Policy", "no-referrer").unwrap())
}
