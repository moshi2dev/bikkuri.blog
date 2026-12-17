use std::{
    collections::HashMap,
    net::TcpListener,
    sync::{Arc, Mutex},
    thread,
    time::{Duration, Instant},
};

use openidconnect::{
    core::{
        CoreAuthDisplay, CoreClaimName, CoreClaimType, CoreClient, CoreClientAuthMethod,
        CoreGrantType, CoreJsonWebKey, CoreJweContentEncryptionAlgorithm,
        CoreJweKeyManagementAlgorithm, CoreProviderMetadata, CoreResponseMode, CoreResponseType,
        CoreSubjectIdentifierType,
    },
    AccessTokenHash, AdditionalProviderMetadata, AuthType, AuthorizationCode, ClientId, CsrfToken,
    IssuerUrl, Nonce, OAuth2TokenResponse, PkceCodeChallenge, PkceCodeVerifier, ProviderMetadata,
    RedirectUrl, RefreshToken, RevocationUrl, TokenResponse,
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use tiny_http::{Header, Method, Response, Server};
use url::Url;

use super::credentials::{
    get_host_id, read_registration, write_credential, write_registration, Credential, Registration,
};

const ISSUER: &str = "https://auth.openai.com";
const RESOURCE: &str = "https://api.openai.com/v1";
// 以前の TypeScript 実装と同じスコープを一度ずつ要求する
const SCOPES: &str =
    "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
const DYNAMIC_CLIENT_ID: &str = "dynamic_agent_client";
const AUTHORIZATION_TTL: Duration = Duration::from_secs(10 * 60);

#[derive(Clone, Debug, Deserialize, Serialize)]
struct RevocationProviderMetadata {
    revocation_endpoint: String,
}

impl AdditionalProviderMetadata for RevocationProviderMetadata {}

type ProviderMetadataWithRevocation = ProviderMetadata<
    RevocationProviderMetadata,
    CoreAuthDisplay,
    CoreClientAuthMethod,
    CoreClaimName,
    CoreClaimType,
    CoreGrantType,
    CoreJweContentEncryptionAlgorithm,
    CoreJweKeyManagementAlgorithm,
    CoreJsonWebKey,
    CoreResponseMode,
    CoreResponseType,
    CoreSubjectIdentifierType,
>;

#[derive(Clone, Default)]
pub struct OAuthState {
    pending: Arc<Mutex<HashMap<String, PendingAuthorization>>>,
}

#[derive(Clone)]
struct PendingAuthorization {
    client_id: String,
    nonce: String,
    verifier: String,
    redirect_uri: String,
    created_at: Instant,
}

pub fn start_sign_in(app: AppHandle, state: OAuthState) -> Result<String, String> {
    let listener = TcpListener::bind(("127.0.0.1", 0)).map_err(|_| "REQUEST_FAILED".to_owned())?;
    let port = listener
        .local_addr()
        .map_err(|_| "REQUEST_FAILED".to_owned())?
        .port();
    let server = Server::from_listener(listener, None).map_err(|_| "REQUEST_FAILED".to_owned())?;
    let redirect_uri = format!("http://127.0.0.1:{port}/auth/callback");
    let registration = read_registration(&app)?;
    let client_id = registration
        .map(|value| value.client_id)
        .unwrap_or_else(|| DYNAMIC_CLIENT_ID.to_owned());
    let (challenge, verifier) = PkceCodeChallenge::new_random_sha256();
    let csrf_token = CsrfToken::new_random();
    let nonce = Nonce::new_random();
    let authorization_url = build_authorization_url(
        &client_id,
        &redirect_uri,
        &get_host_id(&app)?,
        csrf_token.secret(),
        nonce.secret(),
        challenge.as_str(),
    )?;
    let state_value = csrf_token.secret().clone();

    {
        let mut pending = state
            .pending
            .lock()
            .map_err(|_| "REQUEST_FAILED".to_owned())?;
        pending.retain(|_, value| value.created_at.elapsed() < AUTHORIZATION_TTL);
        pending.insert(
            state_value.clone(),
            PendingAuthorization {
                client_id: client_id.clone(),
                nonce: nonce.secret().clone(),
                verifier: verifier.secret().clone(),
                redirect_uri: redirect_uri.clone(),
                created_at: Instant::now(),
            },
        );
    }

    let callback_state = state.clone();
    thread::Builder::new()
        .name("bikkuri-oauth-callback".to_owned())
        .spawn(move || accept_callback(server, port, app, callback_state))
        .map_err(|_| "REQUEST_FAILED".to_owned())?;

    Ok(authorization_url.into())
}

fn build_authorization_url(
    client_id: &str,
    redirect_uri: &str,
    host_id: &str,
    state: &str,
    nonce: &str,
    code_challenge: &str,
) -> Result<Url, String> {
    let mut url = Url::parse(&format!("{ISSUER}/api/accounts/authorize"))
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    let mut query = url.query_pairs_mut();
    query
        .append_pair("client_id", client_id)
        .append_pair("ext_agent_host_id", host_id)
        .append_pair("response_type", "code")
        .append_pair("redirect_uri", redirect_uri)
        .append_pair("scope", SCOPES)
        .append_pair("resource", RESOURCE)
        .append_pair("state", state)
        .append_pair("nonce", nonce)
        .append_pair("code_challenge_method", "S256")
        .append_pair("code_challenge", code_challenge);
    if client_id == DYNAMIC_CLIENT_ID {
        query.append_pair("agent_name_hint", "bikkuri.blog");
    }
    drop(query);
    Ok(url)
}

fn discover_provider(
    http_client: &reqwest::blocking::Client,
) -> Result<CoreProviderMetadata, String> {
    let issuer = IssuerUrl::new(ISSUER.to_owned()).map_err(|_| "REQUEST_FAILED".to_owned())?;
    CoreProviderMetadata::discover(&issuer, http_client).map_err(|_| "REQUEST_FAILED".to_owned())
}

fn accept_callback(server: Server, port: u16, app: AppHandle, state: OAuthState) {
    let started_at = Instant::now();
    while started_at.elapsed() < AUTHORIZATION_TTL {
        match server.recv_timeout(Duration::from_millis(250)) {
            Ok(Some(request)) => {
                let status = process_callback(&request, port, &app, &state);
                let _ = app.emit("chatgpt:sign-in", status);
                if let Ok(response) = callback_response(status) {
                    let _ = request.respond(response);
                }
                return;
            }
            Ok(None) => {}
            Err(_) => return,
        }
    }
}

fn callback_response(status: &'static str) -> Result<Response<std::io::Cursor<Vec<u8>>>, ()> {
    let message = match status {
        "connected" => "ChatGPT に接続しました。",
        "plan_usage_disabled" => "ChatGPT のプラン利用を許可して再接続してください。",
        "permission_not_granted" => "ChatGPT への接続が許可されませんでした。",
        "expired_sign_in" => "認証期限が切れました。アプリから再試行してください。",
        _ => "認証に失敗しました。アプリから再試行してください。",
    };
    let html = include_str!("callback.html")
        .replace("{{message}}", message)
        .replace("{{status}}", status);
    Ok(Response::from_string(html)
        .with_header(Header::from_bytes("Content-Type", "text/html; charset=utf-8")?)
        .with_header(Header::from_bytes("Cache-Control", "no-store")?)
        .with_header(Header::from_bytes("Referrer-Policy", "no-referrer")?))
}

fn process_callback(
    request: &tiny_http::Request,
    port: u16,
    app: &AppHandle,
    state: &OAuthState,
) -> &'static str {
    let host = request
        .headers()
        .iter()
        .find(|header| header.field.equiv("Host"))
        .map(|header| header.value.as_str());
    let Some(url) = callback_url(request.method(), host, request.url(), port) else {
        return "invalid_callback";
    };

    let params: HashMap<String, String> = url.query_pairs().into_owned().collect();
    let Some(state_value) = params.get("state") else {
        return "expired_sign_in";
    };
    let pending = match state.pending.lock() {
        Ok(mut values) => values.remove(state_value),
        Err(_) => return "sign_in_failed",
    };
    let Some(pending) = pending else {
        return "expired_sign_in";
    };
    if pending.created_at.elapsed() >= AUTHORIZATION_TTL {
        return "expired_sign_in";
    }
    if params.contains_key("error") {
        return "permission_not_granted";
    }

    match exchange_authorization_code(app, &pending, &params) {
        Ok(true) => "connected",
        Ok(false) => "plan_usage_disabled",
        Err(_) => "sign_in_failed",
    }
}

fn callback_url(method: &Method, host: Option<&str>, target: &str, port: u16) -> Option<Url> {
    if method != &Method::Get || host != Some(format!("127.0.0.1:{port}").as_str()) {
        return None;
    }
    let url = Url::parse(&format!("http://127.0.0.1:{port}{target}")).ok()?;
    (url.path() == "/auth/callback").then_some(url)
}

fn exchange_authorization_code(
    app: &AppHandle,
    pending: &PendingAuthorization,
    params: &HashMap<String, String>,
) -> Result<bool, String> {
    let code = params
        .get("code")
        .ok_or_else(|| "sign_in_failed".to_owned())?;
    let callback_client_id = params.get("client_id");
    let client_id = callback_client_id.unwrap_or(&pending.client_id);
    if client_id.is_empty() || client_id == DYNAMIC_CLIENT_ID {
        return Err("sign_in_failed".to_owned());
    }
    if pending.client_id != DYNAMIC_CLIENT_ID
        && callback_client_id.is_some_and(|value| value != &pending.client_id)
    {
        return Err("sign_in_failed".to_owned());
    }

    let http_client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(15))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "sign_in_failed".to_owned())?;
    let metadata = discover_provider(&http_client).map_err(|_| "sign_in_failed".to_owned())?;
    let client =
        CoreClient::from_provider_metadata(metadata, ClientId::new(client_id.to_owned()), None)
            .set_auth_type(AuthType::RequestBody)
            .set_redirect_uri(
                RedirectUrl::new(pending.redirect_uri.clone())
                    .map_err(|_| "sign_in_failed".to_owned())?,
            );
    let token = client
        .exchange_code(AuthorizationCode::new(code.to_owned()))
        .map_err(|_| "sign_in_failed".to_owned())?
        .set_pkce_verifier(PkceCodeVerifier::new(pending.verifier.clone()))
        .add_extra_param("resource", RESOURCE)
        .request(&http_client)
        .map_err(|_| "sign_in_failed".to_owned())?;
    let id_token = token
        .id_token()
        .ok_or_else(|| "sign_in_failed".to_owned())?;
    let claims = id_token
        .claims(
            &client.id_token_verifier(),
            &Nonce::new(pending.nonce.clone()),
        )
        .map_err(|_| "sign_in_failed".to_owned())?;
    if let Some(expected_hash) = claims.access_token_hash() {
        let actual_hash = AccessTokenHash::from_token(
            token.access_token(),
            id_token
                .signing_alg()
                .map_err(|_| "sign_in_failed".to_owned())?,
            id_token
                .signing_key(&client.id_token_verifier())
                .map_err(|_| "sign_in_failed".to_owned())?,
        )
        .map_err(|_| "sign_in_failed".to_owned())?;
        if actual_hash != *expected_hash {
            return Err("sign_in_failed".to_owned());
        }
    }
    let subject = claims.subject().as_str();
    let registration = read_registration(app)?;
    if registration
        .as_ref()
        .is_some_and(|value| value.client_id != *client_id || value.subject != subject)
    {
        return Err("sign_in_failed".to_owned());
    }

    let access_token = token.access_token().secret();
    let refresh_token = token
        .refresh_token()
        .ok_or_else(|| "sign_in_failed".to_owned())?
        .secret();
    let expires_in = token
        .expires_in()
        .ok_or_else(|| "sign_in_failed".to_owned())?
        .as_secs();
    let scopes: Vec<String> = token
        .scopes()
        .map(|scopes| {
            scopes
                .iter()
                .map(|scope| scope.as_ref().to_owned())
                .collect()
        })
        .unwrap_or_else(|| SCOPES.split_whitespace().map(str::to_owned).collect());
    let expires_at =
        super::credentials::current_time_millis()?.saturating_add(expires_in.saturating_mul(1000));
    let registration = Registration {
        client_id: client_id.to_owned(),
        subject: subject.to_owned(),
    };
    write_registration(app, &registration)?;
    write_credential(&Credential {
        client_id: registration.client_id,
        subject: registration.subject,
        email: claims.email().map(|email| email.as_str().to_owned()),
        access_token: access_token.to_owned(),
        refresh_token: refresh_token.to_owned(),
        expires_at,
        scopes: scopes.clone(),
    })?;

    Ok(scopes
        .iter()
        .any(|scope| scope == "chatgpt.tokens.use.direct"))
}

pub(super) fn refresh_tokens(
    client_id: &str,
    refresh_token: &str,
) -> Result<(String, String, u64, Option<Vec<String>>), String> {
    let http_client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(15))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "CREDENTIAL_REFRESH_FAILED".to_owned())?;
    let metadata =
        discover_provider(&http_client).map_err(|_| "CREDENTIAL_REFRESH_FAILED".to_owned())?;
    let client =
        CoreClient::from_provider_metadata(metadata, ClientId::new(client_id.to_owned()), None)
            .set_auth_type(AuthType::RequestBody);
    let token = client
        .exchange_refresh_token(&RefreshToken::new(refresh_token.to_owned()))
        .map_err(|_| "CREDENTIAL_REFRESH_FAILED".to_owned())?
        .add_extra_param("resource", RESOURCE)
        .request(&http_client)
        .map_err(|_| "CREDENTIAL_REFRESH_FAILED".to_owned())?;
    let access_token = token.access_token().secret().to_owned();
    let refresh_token = token
        .refresh_token()
        .map(|value| value.secret().to_owned())
        .unwrap_or_else(|| refresh_token.to_owned());
    let expires_in = token
        .expires_in()
        .ok_or_else(|| "CREDENTIAL_REFRESH_FAILED".to_owned())?
        .as_secs();
    let scopes = token.scopes().map(|scopes| {
        scopes
            .iter()
            .map(|scope| scope.as_ref().to_owned())
            .collect()
    });
    Ok((access_token, refresh_token, expires_in, scopes))
}

pub(super) fn revoke_refresh_token(client_id: &str, refresh_token: &str) -> Result<(), String> {
    let http_client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(10))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    let issuer = IssuerUrl::new(ISSUER.to_owned()).map_err(|_| "REQUEST_FAILED".to_owned())?;
    let metadata = ProviderMetadataWithRevocation::discover(&issuer, &http_client)
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    let endpoint = RevocationUrl::new(metadata.additional_metadata().revocation_endpoint.clone())
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    let client = CoreClient::from_provider_metadata(
        metadata,
        ClientId::new(client_id.to_owned()),
        None,
    )
    .set_auth_type(AuthType::RequestBody)
    .set_revocation_url(endpoint);
    client
        .revoke_token(RefreshToken::new(refresh_token.to_owned()).into())
        .map_err(|_| "REQUEST_FAILED".to_owned())?
        .request(&http_client)
        .map_err(|_| "REQUEST_FAILED".to_owned())
}

#[cfg(test)]
mod tests {
    #[test]
    fn callback_shows_the_result_and_keeps_the_app_link() {
        for (status, message) in [
            ("connected", "ChatGPT に接続しました。"),
            ("sign_in_failed", "認証に失敗しました。"),
        ] {
            let response = super::callback_response(status).unwrap();
            assert_eq!(response.status_code().0, 200);
            let html = String::from_utf8(response.into_reader().into_inner()).unwrap();
            assert!(html.contains(message));
            assert!(html.contains(&format!("bikkuri://auth/callback?chatgpt={status}")));
        }
    }

    use super::{build_authorization_url, callback_url, DYNAMIC_CLIENT_ID, RESOURCE, SCOPES};
    use tiny_http::Method;

    #[test]
    fn builds_the_initial_authorization_url_with_the_supported_parameters() {
        let url = build_authorization_url(
            DYNAMIC_CLIENT_ID,
            "http://127.0.0.1:43210/auth/callback",
            "urn:uuid:host-id",
            "state-value",
            "nonce-value",
            "pkce-challenge",
        )
        .unwrap();
        let params: std::collections::HashMap<_, _> = url.query_pairs().into_owned().collect();

        assert_eq!(
            url.as_str().split('?').next(),
            Some("https://auth.openai.com/api/accounts/authorize")
        );
        assert_eq!(params["client_id"], DYNAMIC_CLIENT_ID);
        assert_eq!(params["ext_agent_host_id"], "urn:uuid:host-id");
        assert_eq!(params["response_type"], "code");
        assert_eq!(
            params["redirect_uri"],
            "http://127.0.0.1:43210/auth/callback"
        );
        assert_eq!(params["scope"], SCOPES);
        assert_eq!(params["resource"], RESOURCE);
        assert_eq!(params["state"], "state-value");
        assert_eq!(params["nonce"], "nonce-value");
        assert_eq!(params["code_challenge_method"], "S256");
        assert_eq!(params["code_challenge"], "pkce-challenge");
        assert_eq!(params["agent_name_hint"], "bikkuri.blog");
        assert_eq!(params.len(), 11);
    }

    #[test]
    fn omits_the_agent_name_hint_for_an_existing_registration() {
        let url = build_authorization_url(
            "oaiapp_existing",
            "http://127.0.0.1:43210/auth/callback",
            "urn:uuid:host-id",
            "state-value",
            "nonce-value",
            "pkce-challenge",
        )
        .unwrap();
        let params: std::collections::HashMap<_, _> = url.query_pairs().into_owned().collect();

        assert!(!params.contains_key("agent_name_hint"));
        assert_eq!(params.len(), 10);
    }

    #[test]
    fn accepts_callback_from_the_expected_loopback_host() {
        let callback = callback_url(
            &Method::Get,
            Some("127.0.0.1:43210"),
            "/auth/callback?state=state-value&code=auth-code",
            43210,
        )
        .unwrap();
        let params: std::collections::HashMap<_, _> = callback.query_pairs().into_owned().collect();
        assert_eq!(params["state"], "state-value");
        assert_eq!(params["code"], "auth-code");
    }

    #[test]
    fn rejects_non_get_requests_and_unexpected_hosts_or_paths() {
        assert!(callback_url(
            &Method::Post,
            Some("127.0.0.1:43210"),
            "/auth/callback",
            43210,
        )
        .is_none());
        assert!(callback_url(
            &Method::Get,
            Some("localhost:43210"),
            "/auth/callback",
            43210,
        )
        .is_none());
        assert!(callback_url(&Method::Get, Some("127.0.0.1:43210"), "/other", 43210,).is_none());
    }
}
