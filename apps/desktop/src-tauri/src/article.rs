use std::{sync::Mutex, time::Duration};

use keyring::{Entry, Error as KeyringError};
use nostr_sdk::prelude::*;
use uuid::Uuid;

const KEY_ERROR: &str = "ARTICLE_KEY_FAILED";
const RELAY_ERROR: &str = "ARTICLE_RELAY_FAILED";

fn load_or_create_keys(entry: &Entry) -> Result<Keys, &'static str> {
    match entry.get_secret() {
        Ok(bytes) => SecretKey::from_slice(&bytes)
            .map(Keys::new)
            .map_err(|_| KEY_ERROR),
        Err(KeyringError::NoEntry) => {
            let keys = Keys::generate();
            entry
                .set_secret(keys.secret_key().as_secret_bytes())
                .map_err(|_| KEY_ERROR)?;
            Ok(keys)
        }
        Err(_) => Err(KEY_ERROR),
    }
}

fn sign_article(
    title: &str,
    content: &str,
    image_url: Option<&str>,
    entry: &Entry,
) -> Result<Event, &'static str> {
    if title.trim().is_empty() || content.trim().is_empty() {
        return Err("INVALID_ARTICLE");
    }
    let mut builder = EventBuilder::long_form_text_note(content)
        .tag(Tag::identifier(Uuid::new_v4().to_string()))
        .tag(Tag::title(title.trim()));
    if let Some(image_url) = image_url.map(str::trim).filter(|url| !url.is_empty()) {
        let url = Url::parse(image_url).map_err(|_| "INVALID_ARTICLE_IMAGE")?;
        if !matches!(url.scheme(), "https" | "http")
            || !url.username().is_empty()
            || url.password().is_some()
        {
            return Err("INVALID_ARTICLE_IMAGE");
        }
        builder = builder.tag(Tag::image(url, None));
    }
    // 初回の同時投稿で異なる鍵を保存しないよう、読み出しと作成を直列化する。
    static LOCK: Mutex<()> = Mutex::new(());
    let _guard = LOCK.lock().map_err(|_| KEY_ERROR)?;
    let keys = load_or_create_keys(entry)?;
    builder.sign_with_keys(&keys).map_err(|_| KEY_ERROR)
}

fn parse_relay_url(input: &str) -> Result<RelayUrl, &'static str> {
    let relay = RelayUrl::parse(input).map_err(|_| RELAY_ERROR)?;
    let url: &Url = (&relay).into();
    if !input.starts_with(&format!("{}://", url.scheme()))
        || !url.username().is_empty()
        || url.password().is_some()
        || url.fragment().is_some()
    {
        return Err(RELAY_ERROR);
    }
    Ok(relay)
}

async fn send_article(event: &Event, url: &RelayUrl) -> Result<String, &'static str> {
    let client = Client::default();
    client.add_relay(url).await.map_err(|_| RELAY_ERROR)?;
    let relay = client.relay(url).await.map_err(|_| RELAY_ERROR)?;
    relay
        .try_connect(Duration::from_secs(5))
        .await
        .map_err(|_| RELAY_ERROR)?;
    let result = relay.send_event(event).await;
    relay.disconnect();
    result.map(|id| id.to_hex()).map_err(|_| RELAY_ERROR)
}

#[tauri::command]
pub async fn publish_article(
    title: String,
    content: String,
    relay_url: String,
    image_url: Option<String>,
) -> Result<String, &'static str> {
    let url = parse_relay_url(&relay_url)?;
    let event = tauri::async_runtime::spawn_blocking(move || {
        let entry = Entry::new("bikkuri.blog", "nostr").map_err(|_| KEY_ERROR)?;
        sign_article(&title, &content, image_url.as_deref(), &entry)
    })
    .await
    .map_err(|_| KEY_ERROR)??;
    send_article(&event, &url).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_publish_destination() {
        for input in ["ws://127.0.0.1:8080/", "wss://relay.example.com/articles"] {
            assert_eq!(parse_relay_url(input).unwrap().as_str(), input);
        }
        for input in [
            "https://relay.example.com/",
            "ws:example.com",
            "wss://user:pass@relay.example.com/",
            "ws://relay.example.com/#fragment",
            "",
        ] {
            assert_eq!(parse_relay_url(input).unwrap_err(), RELAY_ERROR);
        }
    }

    fn mock_entry() -> Entry {
        Entry::new_with_credential(Box::new(keyring::mock::MockCredential::default()))
    }

    #[test]
    fn signs_distinct_articles_with_the_saved_key() {
        let entry = mock_entry();
        let sign = || sign_article(" 題名 ", "    code\n", None, &entry).unwrap();
        let first = sign();
        let second = sign();
        first.verify().unwrap();
        assert_eq!(first.kind, Kind::LongFormTextNote);
        assert_eq!(first.content, "    code\n");
        assert_eq!(
            first.tags.find(TagKind::Title).unwrap().content(),
            Some("題名")
        );
        assert_eq!(first.pubkey, second.pubkey);
        assert_ne!(
            first.tags.identifier().unwrap(),
            second.tags.identifier().unwrap()
        );
    }

    #[test]
    fn rejects_blank_fields_and_preserves_invalid_keys() {
        let entry = mock_entry();
        assert!(sign_article(" ", "本文", None, &entry).is_err());
        assert!(sign_article("題名", "\n", None, &entry).is_err());
        assert!(matches!(entry.get_secret(), Err(KeyringError::NoEntry)));
        entry.set_secret(&[0; 32]).unwrap();
        assert_eq!(
            sign_article("題名", "本文", None, &entry).unwrap_err(),
            KEY_ERROR
        );
        assert_eq!(entry.get_secret().unwrap(), [0; 32]);
    }

    #[test]
    fn signs_optional_article_image() {
        let entry = mock_entry();
        let image = "https://example.com/cover.png";
        let event = sign_article("題名", "プロンプト", Some(image), &entry).unwrap();
        assert_eq!(
            event.tags.find(TagKind::Image).unwrap().content(),
            Some(image)
        );
        let event = sign_article("題名", "プロンプト", None, &entry).unwrap();
        assert!(event.tags.find(TagKind::Image).is_none());
        assert_eq!(
            sign_article("題名", "プロンプト", Some("file:///cover.png"), &entry).unwrap_err(),
            "INVALID_ARTICLE_IMAGE"
        );
    }

    #[test]
    #[ignore = "OS の資格情報ストアにテスト用の鍵を一時保存する"]
    fn reload_author_from_keyring() {
        let account = format!("nostr-test-{}", Uuid::new_v4());
        let open = || Entry::new("bikkuri.blog.test", &account).unwrap();
        let entry = open();
        let first = load_or_create_keys(&entry).unwrap();
        let second = load_or_create_keys(&open());
        entry.delete_credential().unwrap();
        assert_eq!(first.public_key(), second.unwrap().public_key());
    }

    #[test]
    #[ignore = "ローカルリレーにテスト記事を保存する"]
    fn round_trip_article() {
        tauri::async_runtime::block_on(async {
            let port = std::env::var("TEST_RELAY_PORT")
                .map(|port| port.parse::<u16>().unwrap())
                .unwrap_or(8080);
            let url = parse_relay_url(&format!("ws://127.0.0.1:{port}/")).unwrap();
            let event = sign_article("投稿テスト", "確認用の本文", None, &mock_entry()).unwrap();
            assert_eq!(send_article(&event, &url).await.unwrap(), event.id.to_hex());
            let reader = Client::default();
            reader.add_relay(&url).await.unwrap();
            reader
                .relay(url)
                .await
                .unwrap()
                .try_connect(Duration::from_secs(5))
                .await
                .unwrap();
            let saved = reader
                .fetch_events(Filter::new().id(event.id), Duration::from_secs(5))
                .await
                .unwrap();
            assert_eq!(saved.iter().next(), Some(&event));
            reader.shutdown().await;
        });
    }
}
