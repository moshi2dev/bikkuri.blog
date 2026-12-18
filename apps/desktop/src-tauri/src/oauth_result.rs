use std::{
    io::{Read, Write},
    thread,
    time::{Duration, Instant},
};

use tauri::AppHandle;
use tiny_http::{Header, Method, Request, Response, Server};
use url::Url;

const PAGE: &str = "/oauth-result.html";
const PAGE_TTL: Duration = Duration::from_secs(30);

#[derive(Clone, Copy)]
pub(crate) enum Outcome {
    Connected,
    Cancelled,
    PermissionDenied,
    PlanUsageDisabled,
    Expired,
    Failed,
}

impl Outcome {
    fn fragment(self) -> &'static str {
        match self {
            Self::Connected => "connected",
            Self::Cancelled => "cancelled",
            Self::PermissionDenied => "permission_not_granted",
            Self::PlanUsageDisabled => "plan_usage_disabled",
            Self::Expired => "expired_sign_in",
            Self::Failed => "sign_in_failed",
        }
    }
}

pub(crate) fn respond(request: Request, app: &AppHandle, status: Outcome) {
    if let Some(url) = app
        .config()
        .build
        .dev_url
        .as_ref()
        .filter(|_| tauri::is_dev())
    {
        redirect(request, result_location(Some(url), status));
        return;
    }

    let Ok(server) = Server::http(("127.0.0.1", 0)) else {
        let _ = request.respond(private(Response::empty(500)));
        return;
    };
    let Some(address) = server.server_addr().to_ip() else {
        let _ = request.respond(private(Response::empty(500)));
        return;
    };
    let Ok(origin) = Url::parse(&format!("http://{address}")) else {
        let _ = request.respond(private(Response::empty(500)));
        return;
    };
    if redirect(request, result_location(Some(&origin), status)) {
        let app = app.clone();
        thread::spawn(move || serve(server, address.to_string(), app));
    }
}

fn redirect(request: Request, location: String) -> bool {
    let Ok(location) = Header::from_bytes("Location", location) else {
        let _ = request.respond(Response::empty(500));
        return false;
    };
    // 認証ごとに待ち受けを作り直すため、古い接続をブラウザに再利用させない。
    // tiny_http は Connection ヘッダーを除去するので、既定で接続を閉じる HTTP/1.0 で返す。
    let mut writer = request.into_writer();
    private(Response::empty(303))
        .with_header(location)
        .raw_print(&mut writer, tiny_http::HTTPVersion(1, 0), &[], false, None)
        .and_then(|()| writer.flush())
        .is_ok()
}

fn serve(server: Server, host: String, app: AppHandle) {
    let deadline = Instant::now() + PAGE_TTL;
    let resolver = app.asset_resolver();
    while let Some(remaining) = deadline.checked_duration_since(Instant::now()) {
        let Ok(Some(request)) = server.recv_timeout(remaining) else {
            break;
        };
        let path = request.url();
        let asset = (request.method() == &Method::Get
            && request
                .headers()
                .iter()
                .any(|header| header.field.equiv("Host") && header.value.as_str() == host))
        .then(|| asset_mime(path))
        .flatten()
        .and_then(|mime| {
            resolver
                .get(path.to_owned())
                .filter(|asset| {
                    asset.mime_type().split(';').next() == Some(mime)
                        || mime == "text/javascript"
                            && asset.mime_type() == "application/javascript"
                })
                .map(|asset| (asset, mime))
        });
        if let Some((asset, mime)) = asset {
            let _ = request.respond(
                private(Response::from_data(asset.bytes))
                    .with_header(header("Content-Type", mime))
                    .with_header(header("X-Content-Type-Options", "nosniff"))
                    .with_header(header(
                        "Content-Security-Policy",
                        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'",
                    )),
            );
        } else {
            let _ = request.respond(private(Response::empty(404)));
        }
    }
}

fn result_location(dev_url: Option<&Url>, status: Outcome) -> String {
    let path = format!("{PAGE}#{}", status.fragment());
    dev_url
        .and_then(|base| base.join(&path).ok())
        .map_or(path, |url| url.into())
}

fn asset_mime(path: &str) -> Option<&'static str> {
    if path == PAGE {
        return Some("text/html");
    }
    let filename = path.strip_prefix("/assets/")?;
    let (name, extension) = filename.rsplit_once('.')?;
    if name.is_empty()
        || filename.contains("..")
        || !name
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.'))
    {
        return None;
    }
    match extension {
        "js" => Some("text/javascript"),
        "css" => Some("text/css"),
        _ => None,
    }
}

fn header(name: &'static str, value: &'static str) -> Header {
    Header::from_bytes(name, value).expect("valid static HTTP header")
}

fn private<R: Read>(response: Response<R>) -> Response<R> {
    response
        .with_header(header("Cache-Control", "no-store"))
        .with_header(header("Referrer-Policy", "no-referrer"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn consecutive_sign_ins_reach_the_new_callback_server() {
        let browser = reqwest::blocking::Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(Duration::from_secs(3))
            .build()
            .unwrap();
        let first = Server::http("127.0.0.1:0").unwrap();
        let address = first.server_addr().to_ip().unwrap();
        let visit = |server: Server| {
            let responder = thread::spawn(move || {
                let request = server
                    .recv_timeout(Duration::from_secs(2))
                    .unwrap()
                    .expect("新しい待ち受けにコールバックが届く");
                redirect(request, result_location(None, Outcome::Connected))
            });
            let response = browser.get(format!("http://{address}/callback")).send();
            assert!(responder.join().unwrap());
            let response = response.unwrap();
            assert_eq!(response.status(), 303);
            assert_eq!(
                response.headers()["location"],
                "/oauth-result.html#connected"
            );
            assert_eq!(response.headers()["cache-control"], "no-store");
            assert_eq!(response.headers()["referrer-policy"], "no-referrer");
            assert!(response.bytes().unwrap().is_empty());
        };
        visit(first);
        let deadline = Instant::now() + Duration::from_secs(1);
        let second = loop {
            match Server::http(address) {
                Ok(server) => break server,
                Err(_) if Instant::now() < deadline => thread::sleep(Duration::from_millis(10)),
                Err(error) => panic!("{error}"),
            }
        };
        visit(second);
    }

    #[test]
    fn result_redirect_contains_only_the_status() {
        assert_eq!(
            result_location(None, Outcome::Connected),
            "/oauth-result.html#connected"
        );
        assert_eq!(
            result_location(None, Outcome::Cancelled),
            "/oauth-result.html#cancelled"
        );
        let dev = Url::parse("http://127.0.0.1:5174/?code=discarded").unwrap();
        assert_eq!(
            result_location(Some(&dev), Outcome::Failed),
            "http://127.0.0.1:5174/oauth-result.html#sign_in_failed"
        );
    }

    #[test]
    fn only_serves_the_vue_result_page_and_built_scripts_and_styles() {
        assert_eq!(asset_mime(PAGE), Some("text/html"));
        assert_eq!(
            asset_mime("/assets/oauth-result-Ab0_-.js"),
            Some("text/javascript")
        );
        assert_eq!(
            asset_mime("/assets/runtime-dom.esm-bundler-Dynag-SF.js"),
            Some("text/javascript")
        );
        assert_eq!(asset_mime("/assets/style-3.css"), Some("text/css"));
        for path in [
            "/index.html",
            "/assets/.env",
            "/assets/../private.js",
            "/assets/chunk..js",
            "/assets/chunk..name.js",
            "/assets/%2e%2e%2fprivate.js",
            "/assets/styles.css?extra=true",
        ] {
            assert_eq!(asset_mime(path), None);
        }
    }
}
