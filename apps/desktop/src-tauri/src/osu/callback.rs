use super::sign_in_state::Attempt;
use oauth2::CsrfToken;
use std::time::{Duration, Instant};
use tiny_http::{Method, Request, Response, Server};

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
) -> Result<(Request, Result<String, &'static str>), String> {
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
                return Ok((request, result));
            }
        }
        let _ = request.respond(Response::empty(400));
    }
    Err("osu! の認証がタイムアウトしました。".into())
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
        assert!(matches!(
            receive(&server, CsrfToken::new("test".to_owned()), &attempt),
            Err(error) if error == CANCELLED
        ));
        assert!(state.start().is_err());
        drop(server);
        // tiny_http の待ち受けスレッドは Server の破棄後に終了する。
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(1);
        while let Err(error) = std::net::TcpListener::bind(address) {
            assert_eq!(error.kind(), std::io::ErrorKind::AddrInUse);
            assert!(std::time::Instant::now() < deadline, "{error}");
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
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
