use tauri::plugin::{Builder, TauriPlugin};
use tauri::Manager;
use tauri_plugin_opener::OpenerExt;
use url::Url;

pub fn init() -> TauriPlugin<tauri::Wry> {
    Builder::new("article-navigation")
        .js_init_script("window.__BIKKURI_NATIVE_LINKS__ = true;")
        .on_navigation(|webview, url| {
            if webview.label() != "main" {
                return true;
            }
            let dev = webview
                .config()
                .build
                .dev_url
                .as_ref()
                .filter(|_| tauri::is_dev());
            navigate(url, dev, |url| {
                if let Err(error) = webview.opener().open_url(url.as_str(), None::<String>) {
                    eprintln!("外部リンクを開けませんでした: {error}");
                }
            })
        })
        .build()
}

// 「Open Link」もここを通る。外部ページは記事フレームに読み込ませない。
fn navigate(url: &Url, dev: Option<&Url>, open: impl FnOnce(&Url)) -> bool {
    if !matches!(url.scheme(), "http" | "https") {
        return true;
    }
    if !url.username().is_empty() || url.password().is_some() {
        return false;
    }
    if dev.is_some_and(|base| base.origin() == url.origin()) {
        return true;
    }
    // WalletConnect SDK が送金依頼の前に非表示 iframe で読み込む。
    if url.scheme() == "https"
        && matches!(
            url.host_str(),
            Some("verify.walletconnect.org" | "verify.walletconnect.com")
        )
    {
        return true;
    }
    open(url);
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn external_links_open_once_outside_the_webview() {
        let dev = Url::parse("http://127.0.0.1:5174").unwrap();
        for href in ["https://example.org/a?q=1#b", "http://127.0.0.1:5175/"] {
            let url = Url::parse(href).unwrap();
            let mut opened = Vec::new();
            assert!(!navigate(&url, Some(&dev), |u| opened.push(u.to_string())));
            assert_eq!(opened, [href]);
        }
    }

    #[test]
    fn app_and_frame_load_normally_and_credentials_are_blocked() {
        let dev = Url::parse("http://127.0.0.1:5174").unwrap();
        for (href, allowed) in [
            ("about:srcdoc", true),
            ("tauri://localhost/", true),
            ("http://127.0.0.1:5174/article", true),
            ("https://user:secret@example.org/", false),
            ("https://verify.walletconnect.org/v3/attestation?id=1", true),
            ("https://verify.walletconnect.com/v3/attestation?id=1", true),
        ] {
            let url = Url::parse(href).unwrap();
            assert_eq!(navigate(&url, Some(&dev), |_| panic!()), allowed);
        }
    }
}
