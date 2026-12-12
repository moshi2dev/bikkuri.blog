use std::{
    net::TcpListener,
    thread,
    time::{Duration, Instant},
};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;
use tiny_http::{Header, Method, Response, Server, StatusCode};
use url::Url;
use uuid::Uuid;

const PAGE: &str = include_str!("../payment/index.html");
const SCRIPT: &str = include_str!("../payment/payment.js");

#[tauri::command]
pub fn open_payment(
    app: AppHandle,
    recipient: String,
    token: String,
    amount: String,
) -> Result<(), String> {
    let listener =
        TcpListener::bind(("127.0.0.1", 0)).map_err(|_| "送金ページを起動できませんでした。")?;
    let port = listener
        .local_addr()
        .map_err(|_| "送金ページを起動できませんでした。")?
        .port();
    let server =
        Server::from_listener(listener, None).map_err(|_| "送金ページを起動できませんでした。")?;
    let path = format!("/{}/", Uuid::new_v4());
    let mut url = Url::parse(&format!("http://127.0.0.1:{port}{path}"))
        .map_err(|_| "送金ページを起動できませんでした。")?;
    let fragment = url::form_urlencoded::Serializer::new(String::new())
        .append_pair("recipient", &recipient)
        .append_pair("token", &token)
        .append_pair("amount", &amount)
        .finish();
    url.set_fragment(Some(&fragment));
    thread::spawn(move || serve(server, port, path));
    app.opener()
        .open_url(url.to_string(), None::<&str>)
        .map_err(|_| "ブラウザーを開けませんでした。".to_owned())
}

fn serve(server: Server, port: u16, path: String) {
    let deadline = Instant::now() + Duration::from_secs(600);
    let script_path = format!("{path}payment.js");
    while Instant::now() < deadline {
        let request = match server.recv_timeout(Duration::from_secs(1)) {
            Ok(Some(request)) => request,
            Ok(None) => continue,
            Err(_) => break,
        };
        let host = request
            .headers()
            .iter()
            .find(|header| header.field.equiv("host"))
            .map(|header| header.value.as_str());
        let valid =
            host == Some(format!("127.0.0.1:{port}").as_str()) && request.method() == &Method::Get;
        let (body, mime, status) = if valid && request.url() == path {
            (PAGE, "text/html; charset=utf-8", 200)
        } else if valid && request.url() == script_path {
            (SCRIPT, "text/javascript; charset=utf-8", 200)
        } else {
            ("Not found", "text/plain; charset=utf-8", 404)
        };
        let response = Response::from_string(body).with_status_code(StatusCode(status))
            .with_header(Header::from_bytes("Content-Type", mime).unwrap())
            .with_header(Header::from_bytes("Cache-Control", "no-store").unwrap())
            .with_header(Header::from_bytes("Content-Security-Policy", "default-src 'none'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'").unwrap())
            .with_header(Header::from_bytes("X-Content-Type-Options", "nosniff").unwrap());
        let _ = request.respond(response);
    }
}
