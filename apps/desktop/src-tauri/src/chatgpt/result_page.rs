use std::{
    io::Read,
    time::{Duration, Instant},
};

use tauri::AppHandle;
use tiny_http::{Header, Method, Request, Response, Server};
use url::Url;

const PAGE: &str = "/oauth-result.html";
const PAGE_TTL: Duration = Duration::from_secs(30);

pub(super) fn respond(
    server: &Server,
    request: Request,
    port: u16,
    app: &AppHandle,
    status: &'static str,
) {
    let dev_url = tauri::is_dev()
        .then_some(app.config().build.dev_url.as_ref())
        .flatten();
    let location = result_location(dev_url, status);
    let Ok(location) = Header::from_bytes("Location", location) else {
        let _ = request.respond(Response::empty(500));
        return;
    };
    if request
        .respond(private(Response::empty(303)).with_header(location))
        .is_err()
        || dev_url.is_some()
    {
        return;
    }

    let deadline = Instant::now() + PAGE_TTL;
    let host = format!("127.0.0.1:{port}");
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

fn result_location(dev_url: Option<&Url>, status: &str) -> String {
    let path = format!("{PAGE}#{status}");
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
    fn result_redirect_contains_only_the_status() {
        assert_eq!(
            result_location(None, "connected"),
            "/oauth-result.html#connected"
        );
        let dev = Url::parse("http://127.0.0.1:5174/?code=discarded").unwrap();
        assert_eq!(
            result_location(Some(&dev), "sign_in_failed"),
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
