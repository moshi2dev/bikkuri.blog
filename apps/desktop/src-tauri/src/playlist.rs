use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use tauri::AppHandle;
use url::Url;

use crate::{
    chatgpt::{
        responses,
        validation::{validate_model, ChatMessage, Role},
    },
    osu,
};

#[derive(Clone, Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum Search {
    Term { query: String, reason: String },
    Genre { genre: u8, reason: String },
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Track {
    pub(crate) id: u64,
    pub(crate) title: String,
    pub(crate) artist: String,
    pub(crate) cover: Option<String>,
}

fn safe_track(value: &serde_json::Value) -> Option<Track> {
    let id = value.get("id")?.as_u64().filter(|id| *id > 0)?;
    let title = value
        .get("title_unicode")
        .and_then(serde_json::Value::as_str)
        .filter(|v| !v.trim().is_empty())
        .or_else(|| value.get("title").and_then(serde_json::Value::as_str))?;
    let artist = value
        .get("artist_unicode")
        .and_then(serde_json::Value::as_str)
        .filter(|v| !v.trim().is_empty())
        .or_else(|| value.get("artist").and_then(serde_json::Value::as_str))?;
    if title.trim().is_empty() || artist.trim().is_empty() {
        return None;
    }
    let cover = value
        .get("covers")
        .and_then(|covers| covers.get("cover"))
        .and_then(serde_json::Value::as_str)
        .and_then(|raw| {
            let url = Url::parse(raw).ok()?;
            (url.scheme() == "https" && url.host_str() == Some("assets.ppy.sh"))
                .then(|| raw.to_owned())
        });
    Some(Track {
        id,
        title: title.chars().take(240).collect(),
        artist: artist.chars().take(240).collect(),
        cover,
    })
}

#[tauri::command]
pub(crate) async fn select_playlist(
    _app: AppHandle,
    state: tauri::State<'_, crate::playback::PlaybackState>,
    request_id: String,
    model: String,
    article: String,
) -> Result<Vec<Track>, String> {
    if article.trim().is_empty() || article.chars().count() > 20_000 {
        return Err("INVALID_ARTICLE".to_owned());
    }
    validate_model(&model)?;
    state.select(&request_id)?;
    let result = async {
        let plan = responses::run_prompt(model.clone(), vec![ChatMessage { role: Role::User, content: format!(
            "記事に合う osu! の検索案を作成してください。JSON 配列のみを返し、要素は {{\"kind\":\"term\",\"query\":\"曲名・アーティスト・短い音楽キーワード\",\"reason\":\"関連理由\"}} または {{\"kind\":\"genre\",\"genre\":10,\"reason\":\"関連理由\"}}。公式ジャンル ID は 2,3,4,5,7,9,10,11,12,13,14。ジャンル検索を最低 1 件含め、最大 8 件。記事中で音楽家と確認できない人物をアーティスト検索しない。記事: {article}"
        )}], false).await?.text;
        let searches: Vec<Search> =
            serde_json::from_str(&plan).map_err(|_| "INVALID_SEARCH_PLAN".to_owned())?;
        if searches.is_empty()
            || searches.len() > 8
            || !searches.iter().any(|s| matches!(s, Search::Genre { .. }))
        {
            return Err("INVALID_SEARCH_PLAN".to_owned());
        }
        let token = osu::public_api_token().await?;
        let client = reqwest_13::Client::builder()
            .timeout(std::time::Duration::from_secs(12))
            .redirect(reqwest_13::redirect::Policy::none())
            .build()
            .map_err(|_| "REQUEST_FAILED".to_owned())?;
        let mut candidates = HashMap::<u64, Track>::new();
        for search in searches {
            let mut url = Url::parse("https://osu.ppy.sh/api/v2/beatmapsets/search").unwrap();
            let expected_genre = match &search {
                Search::Genre { genre, .. } => Some(*genre),
                Search::Term { .. } => None,
            };
            match search {
                Search::Term { query, reason } => {
                    if query.trim().is_empty()
                        || query.chars().count() > 150
                        || reason.trim().is_empty()
                    {
                        continue;
                    }
                    url.query_pairs_mut().append_pair("q", query.trim());
                }
                Search::Genre { genre, reason } => {
                    if ![2, 3, 4, 5, 7, 9, 10, 11, 12, 13, 14].contains(&genre)
                        || reason.trim().is_empty()
                    {
                        continue;
                    }
                    url.query_pairs_mut()
                        .append_pair("g", &genre.to_string())
                        .append_pair("sort", "plays_desc");
                }
            }
            let response = client
                .get(url)
                .bearer_auth(&token)
                .header(reqwest_13::header::ACCEPT, "application/json")
                .send()
                .await
                .map_err(|_| "OSU_SEARCH_FAILED".to_owned())?
                .error_for_status()
                .map_err(|_| "OSU_SEARCH_FAILED".to_owned())?;
            let body: serde_json::Value = response
                .json()
                .await
                .map_err(|_| "OSU_SEARCH_FAILED".to_owned())?;
            let Some(sets) = body
                .get("beatmapsets")
                .and_then(serde_json::Value::as_array)
            else {
                return Err("OSU_SEARCH_FAILED".to_owned());
            };
            for value in sets.iter().take(30) {
                if expected_genre.is_some_and(|genre| {
                    value.get("genre_id").and_then(serde_json::Value::as_u64)
                        != Some(genre as u64)
                }) {
                    continue;
                }
                if let Some(track) = safe_track(value) {
                    candidates.entry(track.id).or_insert(track);
                }
            }
        }
        if candidates.len() < 2 {
            return Err("NO_TRACKS_FOUND".to_owned());
        }
        let verified: Vec<_> = candidates.values().take(60).cloned().collect();
        let ranking = responses::run_prompt(model, vec![ChatMessage { role: Role::User, content: format!(
            "記事に合う楽曲を順番に選んでください。候補以外の ID を返さず、重複なしの JSON 数値配列のみを返してください。最低 2 件。曲名に記事の語が含まれなくても雰囲気が合えば選べます。記事: {article}\n候補: {}",
            serde_json::to_string(&verified).map_err(|_| "REQUEST_FAILED".to_owned())?
        )}], false).await?.text;
        let ids: Vec<u64> =
            serde_json::from_str(&ranking).map_err(|_| "INVALID_PLAYLIST".to_owned())?;
        let valid: HashSet<u64> = verified.iter().map(|track| track.id).collect();
        if ids.len() < 2
            || ids.iter().any(|id| !valid.contains(id))
            || ids.iter().copied().collect::<HashSet<_>>().len() != ids.len()
        {
            return Err("INVALID_PLAYLIST".to_owned());
        }
        let tracks: Vec<_> = ids
            .into_iter()
            .map(|id| candidates.remove(&id).unwrap())
            .collect();
        Ok(tracks)    }.await;
    match result {
        Ok(tracks) => {
            state.set_tracks(&request_id, tracks.clone())?;
            Ok(tracks)
        }
        Err(error) => {
            state.restore_ready(&request_id);
            Err(error)
        }
    }
}
