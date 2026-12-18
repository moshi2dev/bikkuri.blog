use super::sign_in_state::Attempt;
use super::{callback, OsuConfig, OsuProfile};
use crate::oauth_result::{self, Outcome};
use oauth2::{
    basic::BasicClient, AuthType, AuthUrl, AuthorizationCode, ClientId, ClientSecret, CsrfToken,
    PkceCodeChallenge, RedirectUrl, Scope, TokenResponse, TokenUrl,
};
use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;
use tiny_http::Server;

const ERROR: &str = "osu! の認証に失敗しました。クライアント設定を確認してください。";

pub(super) fn sign_in(
    app: AppHandle,
    config: &OsuConfig,
    attempt: &Attempt,
    save_profile: impl FnOnce(&OsuProfile) -> Result<(), String>,
) -> Result<OsuProfile, String> {
    let id = config.client_id.trim();
    let secret = config.client_secret.trim();
    if id.is_empty()
        || id.len() > 32
        || !id.bytes().all(|b| b.is_ascii_digit())
        || secret.is_empty()
        || secret.len() > 512
    {
        return Err(ERROR.into());
    }
    let client = BasicClient::new(ClientId::new(id.into()))
        .set_client_secret(ClientSecret::new(secret.into()))
        .set_auth_type(AuthType::RequestBody)
        .set_auth_uri(AuthUrl::new("https://osu.ppy.sh/oauth/authorize".into()).map_err(|_| ERROR)?)
        .set_token_uri(TokenUrl::new("https://osu.ppy.sh/oauth/token".into()).map_err(|_| ERROR)?)
        .set_redirect_uri(RedirectUrl::new(callback::REDIRECT.into()).map_err(|_| ERROR)?);
    let (challenge, verifier) = PkceCodeChallenge::new_random_sha256();
    let (authorization, state) = client
        .authorize_url(CsrfToken::new_random)
        .add_scope(Scope::new("identify".into()))
        .set_pkce_challenge(challenge)
        .url();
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
        let token = client
            .exchange_code(AuthorizationCode::new(code))
            .set_pkce_verifier(verifier)
            .request(&http)
            .map_err(|_| ERROR)?;
        attempt.check()?;
        let profile: OsuProfile = http
            .get("https://osu.ppy.sh/api/v2/me")
            .header(reqwest::header::ACCEPT, "application/json")
            .bearer_auth(token.access_token().secret())
            .send()
            .and_then(|r| r.error_for_status())
            .map_err(|_| ERROR)?
            .json()
            .map_err(|_| ERROR)?;
        if profile.username.trim().is_empty() {
            return Err(ERROR.into());
        }
        attempt.check()?;
        save_profile(&profile)?;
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
