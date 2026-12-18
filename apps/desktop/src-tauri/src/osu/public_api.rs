use super::{clear, read, save, session_key, SESSION_LOCK};
use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use url::Url;

pub(super) const AUTH_URL: &str = match option_env!("OSU_AUTH_URL") {
    Some(url) => url,
    None => "",
};
const REQUIRED: &str = "OSU_SIGN_IN_REQUIRED";
const FAILED: &str = "OSU_SEARCH_FAILED";

pub(super) fn endpoint(action: &str) -> Result<Url, &'static str> {
    let base = auth_origin(AUTH_URL, cfg!(debug_assertions))?;
    base.join(&format!("/osu/{action}"))
        .map_err(|_| super::ERROR)
}

fn auth_origin(value: &str, debug: bool) -> Result<Url, &'static str> {
    const INVALID: &str = "OSU_AUTH_URL に認証サーバーの HTTPS URL を設定してください。";
    let base = Url::parse(value).map_err(|_| INVALID)?;
    let local = debug && base.scheme() == "http" && base.host_str() == Some("127.0.0.1");
    if (base.scheme() != "https" && !local)
        || !base.username().is_empty()
        || base.password().is_some()
        || base.path() != "/"
        || base.query().is_some()
        || base.fragment().is_some()
    {
        return Err(INVALID);
    }
    Ok(base)
}

#[derive(Deserialize, Serialize)]
pub(super) struct Tokens {
    pub(super) access_token: String,
    refresh_token: String,
    expires_at: u64,
}

impl Tokens {
    fn usable_at(&self, time: u64) -> bool {
        self.expires_at.saturating_sub(time) > 120
    }
}

#[derive(Deserialize)]
struct Reply {
    access_token: String,
    refresh_token: String,
    expires_in: u64,
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

pub(super) fn exchange(
    http: &Client,
    action: &str,
    body: &serde_json::Value,
) -> Result<Tokens, &'static str> {
    let start = now();
    let response = http
        .post(endpoint(action)?)
        .json(body)
        .send()
        .map_err(|_| FAILED)?;
    if response.status() == reqwest::StatusCode::UNAUTHORIZED {
        return Err(REQUIRED);
    }
    let reply: Reply = response
        .error_for_status()
        .and_then(|r| r.json())
        .map_err(|_| FAILED)?;
    tokens_from_reply(reply, start)
}

fn tokens_from_reply(reply: Reply, start: u64) -> Result<Tokens, &'static str> {
    if reply.access_token.is_empty() || reply.refresh_token.is_empty() || reply.expires_in == 0 {
        return Err(FAILED);
    }
    Ok(Tokens {
        access_token: reply.access_token,
        refresh_token: reply.refresh_token,
        expires_at: start.checked_add(reply.expires_in).ok_or(FAILED)?,
    })
}

pub(crate) fn require_player_login() -> Result<(), String> {
    read(&session_key()?)?
        .map(|_| ())
        .ok_or_else(|| REQUIRED.to_owned())
}

pub(crate) async fn public_api_token() -> Result<(String, u64, String), String> {
    tauri::async_runtime::spawn_blocking(|| {
        // 同時に選曲しても同じリフレッシュトークンは一度だけ交換する。
        static REFRESH: std::sync::Mutex<()> = std::sync::Mutex::new(());
        let _refresh = REFRESH.lock().map_err(|_| FAILED)?;
        let owner = session_key()?;
        let mut session = read(&owner)?.ok_or(REQUIRED)?;
        if session.tokens.usable_at(now()) {
            return Ok((owner, session.profile.id, session.tokens.access_token));
        }
        let http = Client::builder()
            .timeout(Duration::from_secs(15))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|_| FAILED)?;
        let result = exchange(
            &http,
            "refresh",
            &serde_json::json!({"refresh_token":session.tokens.refresh_token}),
        );
        let _lock = SESSION_LOCK.lock().map_err(|_| FAILED)?;
        // 更新中にログアウトや再接続があれば古いセッションを復元しない。
        if session_key()? != owner
            || read(&owner)?.ok_or(REQUIRED)?.tokens.refresh_token != session.tokens.refresh_token
        {
            return Err(REQUIRED.to_owned());
        }
        if matches!(result, Err(REQUIRED)) {
            clear(&owner)?;
        }
        session.tokens = result?;
        save(&owner, &session)?;
        Ok((owner, session.profile.id, session.tokens.access_token))
    })
    .await
    .map_err(|_| FAILED)?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_https_origins_and_debug_loopback_only() {
        assert!(auth_origin("https://auth.example.org", false).is_ok());
        assert!(auth_origin("http://127.0.0.1:8787", true).is_ok());
        assert!(auth_origin("http://127.0.0.1:8787", false).is_err());
        for value in [
            "",
            "http://example.org",
            "https://user@example.org",
            "https://example.org/path",
        ] {
            assert!(auth_origin(value, true).is_err());
        }
    }

    fn reply() -> Reply {
        Reply {
            access_token: "access".into(),
            refresh_token: "rotated".into(),
            expires_in: 3600,
        }
    }

    #[test]
    fn refreshes_two_minutes_before_expiry_and_persists_rotated_token() {
        let tokens = tokens_from_reply(reply(), 100).unwrap();
        let saved = serde_json::to_vec(&tokens).unwrap();
        let loaded: Tokens = serde_json::from_slice(&saved).unwrap();
        assert_eq!(loaded.refresh_token, "rotated");
        assert!(loaded.usable_at(3579));
        assert!(!loaded.usable_at(3580));
        assert!(!loaded.usable_at(3701));
    }

    #[test]
    fn rejects_incomplete_or_overflowing_replies() {
        assert!(tokens_from_reply(
            Reply {
                refresh_token: String::new(),
                ..reply()
            },
            100
        )
        .is_err());
        assert!(tokens_from_reply(reply(), u64::MAX).is_err());
    }
}
