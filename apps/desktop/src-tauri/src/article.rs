use std::{sync::Mutex, time::Duration};

use keyring::{Entry, Error as KeyringError};
use nostr_sdk::prelude::*;
use uuid::Uuid;

const RECIPIENT_TAG: &str = "jpyc-recipient";
const KEY_ERROR: &str = "ARTICLE_KEY_FAILED";
const RELAY_ERROR: &str = "ARTICLE_RELAY_FAILED";

fn load_or_create_keys(entry: &Entry) -> Result<Keys, &'static str> {
    // 初回の投稿と送金が重なっても同じ鍵を使うよう、読み出しと作成を直列化する。
    static LOCK: Mutex<()> = Mutex::new(());
    let _guard = LOCK.lock().map_err(|_| KEY_ERROR)?;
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

fn nostr_entry() -> Result<Entry, &'static str> {
    Entry::new("bikkuri.blog", "nostr").map_err(|_| KEY_ERROR)
}

fn sign_article(
    title: &str,
    content: &str,
    tip_recipient: Option<&str>,
    entry: &Entry,
) -> Result<Event, &'static str> {
    if title.trim().is_empty() || content.trim().is_empty() {
        return Err("INVALID_ARTICLE");
    }
    let mut builder = EventBuilder::long_form_text_note(content)
        .tag(Tag::identifier(Uuid::new_v4().to_string()))
        .tag(Tag::title(title.trim()));
    if let Some(recipient) = tip_recipient {
        builder = builder.tag(recipient_tag(recipient)?);
    }
    let keys = load_or_create_keys(entry)?;
    builder.sign_with_keys(&keys).map_err(|_| KEY_ERROR)
}

fn recipient_tag(recipient: &str) -> Result<Tag, &'static str> {
    let hex = recipient
        .strip_prefix("0x")
        .ok_or("INVALID_TIP_RECIPIENT")?;
    if hex.len() != 40
        || !hex.bytes().all(|b| b.is_ascii_hexdigit())
        || hex.bytes().all(|b| b == b'0')
    {
        return Err("INVALID_TIP_RECIPIENT");
    }
    Ok(Tag::custom(TagKind::custom(RECIPIENT_TAG), [recipient]))
}

/// 自分の記事を、送金先だけ差し替えて同じ d タグで署名し直す。
fn sign_tip_recipient_change(
    article: &Event,
    tip_recipient: Option<&str>,
    entry: &Entry,
) -> Result<Event, &'static str> {
    if article.kind != Kind::LongFormTextNote
        || article.tags.identifier().is_none()
        || article.verify().is_err()
    {
        return Err("INVALID_ARTICLE");
    }
    let recipient = tip_recipient.map(recipient_tag).transpose()?;
    let keys = load_or_create_keys(entry)?;
    if article.pubkey != keys.public_key() {
        return Err("INVALID_ARTICLE");
    }
    let recipient_kind = TagKind::custom(RECIPIENT_TAG);
    let tags = article
        .tags
        .iter()
        .filter(|tag| tag.kind() != recipient_kind)
        .cloned()
        .chain(recipient);
    // リレーが新しい版として置き換えるよう、前の版より後の時刻にする。
    let created_at = Timestamp::now().max(article.created_at + 1);
    EventBuilder::new(article.kind, &article.content)
        .tags(tags)
        .custom_created_at(created_at)
        .sign_with_keys(&keys)
        .map_err(|_| KEY_ERROR)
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

/// 自分の記事を、記事のアドレスを指定した削除リクエストで取り消す。
fn sign_article_deletion(article: &Event, entry: &Entry) -> Result<Event, &'static str> {
    let identifier = article.tags.identifier().ok_or("INVALID_ARTICLE")?;
    if article.kind != Kind::LongFormTextNote || article.verify().is_err() {
        return Err("INVALID_ARTICLE");
    }
    let keys = load_or_create_keys(entry)?;
    if article.pubkey != keys.public_key() {
        return Err("INVALID_ARTICLE");
    }
    let coordinate = Coordinate::new(article.kind, article.pubkey).identifier(identifier);
    // リレーは削除リクエストの作成時刻以前の版だけを削除するため、記事より前の時刻にしない。
    let created_at = Timestamp::now().max(article.created_at);
    EventBuilder::delete(EventDeletionRequest::new().coordinate(coordinate))
        .custom_created_at(created_at)
        .sign_with_keys(&keys)
        .map_err(|_| KEY_ERROR)
}

#[tauri::command]
pub async fn delete_article(relay_url: String, article: Event) -> Result<(), &'static str> {
    let url = parse_relay_url(&relay_url)?;
    let event = tauri::async_runtime::spawn_blocking(move || {
        sign_article_deletion(&article, &nostr_entry()?)
    })
    .await
    .map_err(|_| KEY_ERROR)??;
    send_article(&event, &url).await?;
    Ok(())
}

#[tauri::command]
pub async fn publish_article(
    title: String,
    content: String,
    relay_url: String,
    tip_recipient: Option<String>,
) -> Result<String, &'static str> {
    let url = parse_relay_url(&relay_url)?;
    let event = tauri::async_runtime::spawn_blocking(move || {
        sign_article(&title, &content, tip_recipient.as_deref(), &nostr_entry()?)
    })
    .await
    .map_err(|_| KEY_ERROR)??;
    let identifier = event.tags.identifier().ok_or("INVALID_ARTICLE")?;
    send_article(&event, &url).await?;
    Ok(format!(
        "{}:{}:{identifier}",
        event.kind.as_u16(),
        event.pubkey
    ))
}

#[tauri::command]
pub async fn change_tip_recipient(
    relay_url: String,
    article: Event,
    tip_recipient: Option<String>,
) -> Result<(), &'static str> {
    let url = parse_relay_url(&relay_url)?;
    let event = tauri::async_runtime::spawn_blocking(move || {
        sign_tip_recipient_change(&article, tip_recipient.as_deref(), &nostr_entry()?)
    })
    .await
    .map_err(|_| KEY_ERROR)??;
    send_article(&event, &url).await?;
    Ok(())
}

#[tauri::command]
pub async fn get_nostr_pubkey() -> Result<String, &'static str> {
    tauri::async_runtime::spawn_blocking(|| {
        let keys = load_or_create_keys(&nostr_entry()?)?;
        Ok(keys.public_key().to_hex())
    })
    .await
    .map_err(|_| KEY_ERROR)?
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

    const RECIPIENT: &str = "0x3333333333333333333333333333333333333333";

    fn mock_entry() -> Entry {
        Entry::new_with_credential(Box::new(keyring::mock::MockCredential::default()))
    }

    #[test]
    fn signs_distinct_articles_with_the_saved_key() {
        let entry = mock_entry();
        let tip_pubkey = load_or_create_keys(&entry).unwrap().public_key();
        let sign = || sign_article(" 題名 ", "    code\n", None, &entry).unwrap();
        let first = sign();
        let second = sign();
        first.verify().unwrap();
        assert!(first.tags.find(TagKind::custom(RECIPIENT_TAG)).is_none());
        assert_eq!(first.kind, Kind::LongFormTextNote);
        assert_eq!(first.content, "    code\n");
        assert_eq!(
            first.tags.find(TagKind::Title).unwrap().content(),
            Some("題名")
        );
        assert_eq!(first.pubkey, second.pubkey);
        assert_eq!(first.pubkey, tip_pubkey);
        assert_ne!(
            first.tags.identifier().unwrap(),
            second.tags.identifier().unwrap()
        );
    }

    #[test]
    fn signs_only_valid_tip_recipients() {
        let entry = mock_entry();
        for recipient in [
            "",
            "0x1234",
            "0x0000000000000000000000000000000000000000",
            "0xgggggggggggggggggggggggggggggggggggggggg",
        ] {
            assert_eq!(
                sign_article("題名", "本文", Some(recipient), &entry).unwrap_err(),
                "INVALID_TIP_RECIPIENT"
            );
        }
        assert!(matches!(entry.get_secret(), Err(KeyringError::NoEntry)));
        let event = sign_article("題名", "本文", Some(RECIPIENT), &entry).unwrap();
        event.verify().unwrap();
        assert_eq!(
            event
                .tags
                .find(TagKind::custom("jpyc-recipient"))
                .unwrap()
                .content(),
            Some(RECIPIENT)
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
    fn changes_only_the_tip_recipient_of_own_articles() {
        let entry = mock_entry();
        let article = sign_article("題名", "本文", Some(RECIPIENT), &entry).unwrap();
        let other = "0x4444444444444444444444444444444444444444";
        let changed = sign_tip_recipient_change(&article, Some(other), &entry).unwrap();
        changed.verify().unwrap();
        assert_eq!(changed.kind, article.kind);
        assert_eq!(changed.pubkey, article.pubkey);
        assert_eq!(changed.content, article.content);
        assert!(changed.created_at > article.created_at);
        assert_eq!(changed.tags.identifier(), article.tags.identifier());
        assert_eq!(
            changed.tags.find(TagKind::Title).unwrap().content(),
            Some("題名")
        );
        let recipients: Vec<_> = changed
            .tags
            .filter(TagKind::custom(RECIPIENT_TAG))
            .map(|tag| tag.content())
            .collect();
        assert_eq!(recipients, [Some(other)]);

        let removed = sign_tip_recipient_change(&changed, None, &entry).unwrap();
        assert!(removed.tags.find(TagKind::custom(RECIPIENT_TAG)).is_none());
        assert_eq!(removed.tags.identifier(), article.tags.identifier());
        assert_eq!(
            sign_tip_recipient_change(&article, Some("0x1234"), &entry).unwrap_err(),
            "INVALID_TIP_RECIPIENT"
        );
    }

    #[test]
    fn rejects_tip_recipient_changes_to_others_articles() {
        let article = sign_article("題名", "本文", None, &mock_entry()).unwrap();
        assert_eq!(
            sign_tip_recipient_change(&article, Some(RECIPIENT), &mock_entry()).unwrap_err(),
            "INVALID_ARTICLE"
        );
        let entry = mock_entry();
        let keys = load_or_create_keys(&entry).unwrap();
        let note = EventBuilder::text_note("本文")
            .sign_with_keys(&keys)
            .unwrap();
        assert_eq!(
            sign_tip_recipient_change(&note, Some(RECIPIENT), &entry).unwrap_err(),
            "INVALID_ARTICLE"
        );
    }

    #[test]
    fn deletes_own_articles_by_address() {
        let entry = mock_entry();
        let article = sign_article("題名", "本文", None, &entry).unwrap();
        let deletion = sign_article_deletion(&article, &entry).unwrap();
        deletion.verify().unwrap();
        assert_eq!(deletion.kind, Kind::EventDeletion);
        assert_eq!(deletion.pubkey, article.pubkey);
        assert!(deletion.created_at >= article.created_at);
        let address = format!(
            "30023:{}:{}",
            article.pubkey,
            article.tags.identifier().unwrap()
        );
        let tags: Vec<_> = deletion.tags.iter().map(|tag| tag.as_slice()).collect();
        assert_eq!(tags, [["a".to_string(), address]]);
    }

    #[test]
    fn deletes_future_articles_after_their_creation() {
        let entry = mock_entry();
        let article = sign_article("題名", "本文", Some(RECIPIENT), &entry).unwrap();
        // 送金先の変更で、作成時刻が現在より後になった記事も削除できる。
        let mut changed = article.clone();
        for _ in 0..3 {
            changed = sign_tip_recipient_change(&changed, None, &entry).unwrap();
        }
        assert!(changed.created_at > Timestamp::now());
        let deletion = sign_article_deletion(&changed, &entry).unwrap();
        assert!(deletion.created_at >= changed.created_at);
    }

    #[test]
    fn rejects_deleting_others_articles() {
        let article = sign_article("題名", "本文", None, &mock_entry()).unwrap();
        assert_eq!(
            sign_article_deletion(&article, &mock_entry()).unwrap_err(),
            "INVALID_ARTICLE"
        );
        let entry = mock_entry();
        let keys = load_or_create_keys(&entry).unwrap();
        let note = EventBuilder::text_note("本文")
            .sign_with_keys(&keys)
            .unwrap();
        assert_eq!(
            sign_article_deletion(&note, &entry).unwrap_err(),
            "INVALID_ARTICLE"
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
            let event =
                sign_article("投稿テスト", "確認用の本文", Some(RECIPIENT), &mock_entry()).unwrap();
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
