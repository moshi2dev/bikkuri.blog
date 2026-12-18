use std::time::Duration;

use serde::Deserialize;

use super::{profile_key, read, OsuConfig, OsuProfile, CLIENT_ACCOUNT};

#[derive(Deserialize)]
struct Token {
    access_token: String,
}

pub(crate) fn require_player_login() -> Result<(), String> {
    read::<OsuProfile>(&profile_key()?)?
        .map(|_| ())
        .ok_or_else(|| "OSU_SIGN_IN_REQUIRED".to_owned())
}

pub(crate) async fn public_api_token() -> Result<String, String> {
    let config = tauri::async_runtime::spawn_blocking(|| {
        require_player_login()?;
        read::<OsuConfig>(CLIENT_ACCOUNT)?.ok_or_else(|| "OSU_SIGN_IN_REQUIRED".to_owned())
    })
    .await
    .map_err(|_| "OSU_SEARCH_FAILED".to_owned())??;
    let client = reqwest_13::Client::builder()
        .timeout(Duration::from_secs(12))
        .redirect(reqwest_13::redirect::Policy::none())
        .build()
        .map_err(|_| "OSU_SEARCH_FAILED".to_owned())?;
    let error = |_| "OSU_SEARCH_FAILED".to_owned();
    let token = client
        .post("https://osu.ppy.sh/oauth/token")
        .json(&serde_json::json!({
            "client_id": config.client_id,
            "client_secret": config.client_secret,
            "grant_type": "client_credentials",
            "scope": "public"
        }))
        .send()
        .await
        .map_err(error)?
        .error_for_status()
        .map_err(error)?
        .json::<Token>()
        .await
        .map_err(error)?;
    Ok(token.access_token)
}
