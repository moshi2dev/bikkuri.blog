use super::sign_in_state::Attempt;
use super::{callback, public_api, Credentials, OsuProfile};
use crate::oauth_result::{self, Outcome};
use oauth2::{CsrfToken, PkceCodeChallenge};
use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;
use tiny_http::Server;

const ERROR: &str = "osu! の認証に失敗しました。クライアント設定を確認してください。";

pub(super) fn sign_in(
    app: AppHandle,
    attempt: &Attempt,
    save_session: impl FnOnce(&Credentials) -> Result<(), String>,
) -> Result<OsuProfile, String> {
    let (challenge, verifier) = PkceCodeChallenge::new_random_sha256();
    let state = CsrfToken::new_random();
    let mut authorization = public_api::endpoint("authorize")?;
    authorization
        .query_pairs_mut()
        .append_pair("state", state.secret())
        .append_pair("code_challenge", challenge.as_str());
    let server =
        Server::http("127.0.0.1:5180").map_err(|_| "認証用のポート 5180 は使用中です。")?;
    attempt.check()?;
    app.opener()
        .open_url(authorization.to_string(), None::<&str>)
        .map_err(|_| ERROR)?;
    let (request, code) = callback::receive(&server, state, attempt)?;
    let denied = code.is_err();
    let result = code.map_err(str::to_owned).and_then(|code| {
        attempt.check()?;
        let http = reqwest::blocking::Client::builder()
            .timeout(Duration::from_secs(15))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|_| ERROR)?;
        let tokens = public_api::exchange(
            &http,
            "token",
            &serde_json::json!({
                "code": code, "code_verifier": verifier.secret()
            }),
        )
        .map_err(|_| ERROR)?;
        attempt.check()?;
        let profile: OsuProfile = http
            .get("https://osu.ppy.sh/api/v2/me")
            .header(reqwest::header::ACCEPT, "application/json")
            .bearer_auth(&tokens.access_token)
            .send()
            .and_then(|r| r.error_for_status())
            .map_err(|_| ERROR)?
            .json()
            .map_err(|_| ERROR)?;
        if profile.username.trim().is_empty() {
            return Err(ERROR.into());
        }
        attempt.check()?;
        save_session(&Credentials {
            profile: profile.clone(),
            tokens,
        })?;
        Ok(profile)
    });
    let status = if result.is_ok() {
        Outcome::Connected
    } else if denied || attempt.check().is_err() {
        Outcome::Cancelled
    } else {
        Outcome::Failed
    };
    oauth_result::respond(request, &app, status);
    result
}
