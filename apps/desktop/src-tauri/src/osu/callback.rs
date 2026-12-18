use super::sign_in_state::Attempt;
use oauth2::CsrfToken;
use std::time::{Duration, Instant};
use tiny_http::{Header, Method, Response, Server};

pub(super) const REDIRECT: &str = "http://localhost:5180/auth/osu/callback";

fn callback_code(target: &str, state: &str) -> Option<Result<String, &'static str>> {
    let query = target.strip_prefix("/auth/osu/callback?")?;
    let mut code = None;
    let mut matched = false;
    let mut denied = false;
    for (key, value) in url::form_urlencoded::parse(query.as_bytes()) {
        match key.as_ref() {
            "state" if matched || value != state => return None,
            "state" => matched = true,
            "error" => denied = true,
            "code" if code.is_some() || value.is_empty() => return None,
            "code" => code = Some(value.into_owned()),
            _ => (),
        }
    }
    match (matched, denied, code) {
        (true, false, Some(code)) => Some(Ok(code)),
        (true, true, None) => Some(Err("osu! の認証がキャンセルされました。")),
        _ => None,
    }
}

pub(super) fn receive(
    server: &Server,
    state: CsrfToken,
    attempt: &Attempt,
) -> Result<String, String> {
    let deadline = Instant::now() + Duration::from_secs(180);
    while let Some(remaining) = deadline.checked_duration_since(Instant::now()) {
        attempt.check()?;
        let Some(request) = server
            .recv_timeout(remaining.min(Duration::from_millis(100)))
            .map_err(|_| super::ERROR)?
        else {
            continue;
        };
        let host = request
            .headers()
            .iter()
            .find(|header| header.field.equiv("Host"))
            .map(|header| header.value.as_str());
        if request.method() == &Method::Get && host == Some("localhost:5180") {
            if let Some(result) = callback_code(request.url(), state.secret()) {
                let _ = request.respond(callback_response(result.is_ok()));
                return result.map_err(str::to_owned);
            }
        }
        let _ = request.respond(Response::empty(400));
    }
    Err("osu! の認証がタイムアウトしました。".into())
}

fn callback_response(accepted: bool) -> Response<std::io::Cursor<Vec<u8>>> {
    let message = if accepted {
        "アプリに戻って osu! の認証結果を確認してください。"
    } else {
        "osu! への接続が許可されませんでした。アプリに戻ってください。"
    };
    Response::from_string(format!(
        "<!doctype html><html lang=ja><meta charset=utf-8><title>bikkuri.blog</title><p>{message}</p>"
    ))
    .with_header(Header::from_bytes("Content-Type", "text/html; charset=utf-8").unwrap())
    .with_header(Header::from_bytes("Cache-Control", "no-store").unwrap())
    .with_header(Header::from_bytes("Referrer-Policy", "no-referrer").unwrap())
}

#[cfg(test)]
mod tests {
    use super::{callback_code, receive, CsrfToken, Server};
    use crate::osu::sign_in_state::{OsuSignInState, CANCELLED};

    #[test]
    fn cancelling_stops_the_callback_wait_and_allows_the_next_attempt() {
        let state = OsuSignInState::default();
        let attempt = state.start().unwrap();
        let server = Server::http("127.0.0.1:0").unwrap();
        let address = server.server_addr().to_ip().unwrap();
        state.cancel().unwrap();
        assert_eq!(
            receive(&server, CsrfToken::new("test".to_owned()), &attempt),
            Err(CANCELLED.to_owned())
        );
        assert!(state.start().is_err());
        drop(server);
        assert!(std::net::TcpListener::bind(address).is_ok());
        drop(attempt);
        assert!(state.start().unwrap().check().is_ok());
    }

    #[test]
    fn accepts_only_the_expected_callback() {
        let check = |query: &str| callback_code(&format!("/auth/osu/callback?{query}"), "current");
        assert!(matches!(check("state=current&code=ok"), Some(Ok(_))));
        assert!(matches!(
            check("error=access_denied&state=current"),
            Some(Err(_))
        ));
        for query in [
            "state=old&code=ok",
            "code=ok",
            "state=current&code=",
            "state=current&code=a&code=b",
            "state=current&error=denied&code=ok",
        ] {
            assert!(check(query).is_none());
        }
        assert!(callback_code("/other?state=current&code=ok", "current").is_none());
    }
}
