use qrcode::{render::svg, QrCode};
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
    decimals: String,
) -> Result<(), String> {
    let uri = payment_uri(&recipient, &token, &amount, &decimals)?;
    let qr = QrCode::new(uri.as_bytes())
        .map_err(|_| "QR コードを作成できませんでした。")?
        .render::<svg::Color>()
        .min_dimensions(320, 320)
        .build();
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
    thread::spawn(move || serve(server, port, path, qr));
    app.opener()
        .open_url(url.to_string(), None::<&str>)
        .map_err(|_| "ブラウザーを開けませんでした。".to_owned())
}

fn payment_uri(
    recipient: &str,
    token: &str,
    amount: &str,
    decimals: &str,
) -> Result<String, String> {
    let invalid = || "投げ銭の設定を確認してください。".to_owned();
    let valid_address = |address: &str| {
        address.len() == 42
            && address.starts_with("0x")
            && address[2..].bytes().all(|c| c.is_ascii_hexdigit())
            && address[2..].bytes().any(|c| c != b'0')
    };
    let decimals: usize = decimals.parse().map_err(|_| invalid())?;
    let mut parts = amount.split('.');
    let whole = parts.next().unwrap_or("");
    let fraction = parts.next();
    if !valid_address(recipient)
        || !valid_address(token)
        || decimals > 77
        || whole.is_empty()
        || whole.len() > 1 && whole.starts_with('0')
        || !whole.bytes().all(|c| c.is_ascii_digit())
        || fraction.is_some_and(|f| {
            f.is_empty() || f.len() > decimals || !f.bytes().all(|c| c.is_ascii_digit())
        })
        || parts.next().is_some()
    {
        return Err(invalid());
    }
    let fraction = fraction.unwrap_or("");
    let units = format!(
        "{}{}{}",
        whole,
        fraction,
        "0".repeat(decimals - fraction.len())
    );
    let units = units.trim_start_matches('0');
    let max = "115792089237316195423570985008687907853269984665640564039457584007913129639935";
    if units.is_empty() || units.len() > max.len() || units.len() == max.len() && units > max {
        return Err(invalid());
    }
    Ok(format!(
        "ethereum:{token}@137/transfer?address={recipient}&uint256={units}"
    ))
}

fn serve(server: Server, port: u16, path: String, qr: String) {
    let deadline = Instant::now() + Duration::from_secs(600);
    let script_path = format!("{path}payment.js");
    let qr_path = format!("{path}qr.svg");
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
        } else if valid && request.url() == qr_path {
            (qr.as_str(), "image/svg+xml", 200)
        } else {
            ("Not found", "text/plain; charset=utf-8", 404)
        };
        let response = Response::from_string(body).with_status_code(StatusCode(status))
            .with_header(Header::from_bytes("Content-Type", mime).unwrap())
            .with_header(Header::from_bytes("Cache-Control", "no-store").unwrap())
            .with_header(Header::from_bytes("Content-Security-Policy", "default-src 'none'; script-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'").unwrap())
            .with_header(Header::from_bytes("X-Content-Type-Options", "nosniff").unwrap());
        let _ = request.respond(response);
    }
}

#[cfg(test)]
mod tests {
    use super::payment_uri;

    const RECIPIENT: &str = "0x1111111111111111111111111111111111111111";
    const TOKEN: &str = "0x2222222222222222222222222222222222222222";

    #[test]
    fn qr_contains_polygon_token_recipient_and_atomic_amount() {
        assert_eq!(
            payment_uri(RECIPIENT, TOKEN, "10.25", "18").unwrap(),
            format!(
                "ethereum:{TOKEN}@137/transfer?address={RECIPIENT}&uint256=10250000000000000000"
            )
        );
    }

    #[test]
    fn qr_rejects_invalid_values() {
        for amount in ["0", "-1", "1.0000000000000000001", "1e18"] {
            assert!(payment_uri(RECIPIENT, TOKEN, amount, "18").is_err());
        }
        assert!(payment_uri("invalid", TOKEN, "10", "18").is_err());
    }
}
