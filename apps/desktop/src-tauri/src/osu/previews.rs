use std::time::Duration;

use serde::{Deserialize, Serialize};

use super::{profile_key, read, OsuConfig, OsuProfile, CLIENT_ACCOUNT};

#[derive(Deserialize)]
struct Token {
    access_token: String,
}

#[derive(Deserialize)]
struct SearchResult {
    beatmapsets: Vec<BeatmapSet>,
}

#[derive(Deserialize)]
struct BeatmapSet {
    id: u64,
    title: String,
    artist: String,
    preview_url: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Preview {
    id: u64,
    title: String,
    artist: String,
    audio_url: String,
}

fn preview(track: BeatmapSet) -> Option<Preview> {
    let path = format!("/preview/{}.mp3", track.id);
    let supplied = track
        .preview_url
        .strip_prefix("https:")
        .unwrap_or(&track.preview_url);
    if track.id == 0 || supplied != format!("//b.ppy.sh{path}") {
        return None;
    }
    Some(Preview {
        id: track.id,
        title: track.title,
        artist: track.artist,
        audio_url: format!("https://b.ppy.sh{path}"),
    })
}

#[tauri::command]
pub(crate) async fn search_osu_previews(query: String) -> Result<Vec<Preview>, String> {
    if query.chars().count() > 100 {
        return Err("曲名またはアーティスト名は100文字まで入力できます。".to_owned());
    }
    let config = tauri::async_runtime::spawn_blocking(|| {
        if read::<OsuProfile>(&profile_key()?)?.is_none() {
            return Err("osu! にログインしてください。".to_owned());
        }
        read::<OsuConfig>(CLIENT_ACCOUNT)?
            .ok_or_else(|| "osu! の接続設定が見つかりません。".to_owned())
    })
    .await
    .map_err(|_| "osu! の接続を確認できませんでした。".to_owned())??;
    let client = reqwest_13::Client::builder()
        .timeout(Duration::from_secs(12))
        .redirect(reqwest_13::redirect::Policy::none())
        .build()
        .map_err(|_| "osu! に接続できませんでした。".to_owned())?;
    let token_error = |_| "osu! の曲を検索する権限を取得できませんでした。".to_owned();
    let token = client
        .post("https://osu.ppy.sh/oauth/token")
        .json(&serde_json::json!({
            "client_id": config.client_id,
            "client_secret": config.client_secret,
            "grant_type": "client_credentials",
            "scope": "public"
        }))
        .send()
        .await
        .map_err(token_error)?
        .error_for_status()
        .map_err(token_error)?
        .json::<Token>()
        .await
        .map_err(token_error)?;
    let search_error = |_| "osu! の曲を取得できませんでした。".to_owned();
    let results = client
        .get("https://osu.ppy.sh/api/v2/beatmapsets/search")
        .bearer_auth(token.access_token)
        .query(&[("q", query.trim())])
        .send()
        .await
        .map_err(search_error)?
        .error_for_status()
        .map_err(search_error)?
        .json::<SearchResult>()
        .await
        .map_err(search_error)?;
    Ok(results
        .beatmapsets
        .into_iter()
        .filter_map(preview)
        .take(15)
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_matching_official_preview_urls() {
        let track = |url: &str| BeatmapSet {
            id: 42,
            title: "曲".to_owned(),
            artist: "作者".to_owned(),
            preview_url: url.to_owned(),
        };
        assert_eq!(
            preview(track("//b.ppy.sh/preview/42.mp3"))
                .unwrap()
                .audio_url,
            "https://b.ppy.sh/preview/42.mp3"
        );
        assert!(preview(track("https://example.org/preview/42.mp3")).is_none());
        assert!(preview(track("//b.ppy.sh/preview/41.mp3")).is_none());
    }
}
