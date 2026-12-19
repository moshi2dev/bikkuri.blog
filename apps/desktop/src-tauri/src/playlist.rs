mod cache;
pub(crate) use cache::PlaylistCache;

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use url::Url;

use crate::{chatgpt::run_playlist_prompt, osu};

const PLAYLIST_SEARCH_INSTRUCTIONS: &str = include_str!("chatgpt/prompts/playlist_search.txt");
const PLAYLIST_RANKING_INSTRUCTIONS: &str = include_str!("chatgpt/prompts/playlist_ranking.txt");

#[derive(Clone, Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum Search {
    Term {
        query: String,
        evidence: String,
        reason: String,
    },
    Genre {
        genre: u8,
        reason: String,
    },
}

#[derive(Serialize)]
struct Candidate {
    #[serde(flatten)]
    track: Track,
    source: Option<String>,
    tags: Option<String>,
    evidence: Option<String>,
}

fn normalized(value: &str) -> String {
    value
        .chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect()
}

fn matches_reference(value: &serde_json::Value, term: &str) -> bool {
    [
        "title",
        "title_unicode",
        "artist",
        "artist_unicode",
        "source",
        "tags",
    ]
    .iter()
    .filter_map(|key| value.get(key).and_then(serde_json::Value::as_str))
    .any(|text| normalized(text).contains(term))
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
    state: tauri::State<'_, crate::playback::PlaybackState>,
    cache: tauri::State<'_, PlaylistCache>,
    request_id: String,
    model: String,
    article: String,
) -> Result<Vec<Track>, String> {
    if article.trim().is_empty() || article.chars().count() > 20_000 {
        return Err("INVALID_ARTICLE".to_owned());
    }
    if model.trim().is_empty() || model.encode_utf16().count() > 200 {
        return Err("MODEL_LIST_FAILED".to_owned());
    }
    let (owner, osu_id, token) = osu::public_api_token().await?;
    state.begin(&request_id)?;
    state.ready(&request_id)?;
    state.select(&request_id)?;
    let key = cache::Key {
        owner,
        osu_id,
        model: model.clone(),
        article: article.clone(),
    };
    let selection = async move {
        let plan = run_playlist_prompt(
            model.clone(),
            format!("{}記事: {article}", PLAYLIST_SEARCH_INSTRUCTIONS.trim_end()),
        )
        .await?
        .text;
        let mut searches: Vec<Search> =
            serde_json::from_str(&plan).map_err(|_| "INVALID_SEARCH_PLAN".to_owned())?;
        if searches.is_empty() || searches.len() > 8 {
            return Err("INVALID_SEARCH_PLAN".to_owned());
        }
        if searches.iter().any(|s| matches!(s, Search::Term { .. })) {
            searches.retain(|s| matches!(s, Search::Term { .. }));
        }
        let client = reqwest_13::Client::builder()
            .timeout(std::time::Duration::from_secs(12))
            .redirect(reqwest_13::redirect::Policy::none())
            .build()
            .map_err(|_| "REQUEST_FAILED".to_owned())?;
        let mut candidates = HashMap::<u64, Candidate>::new();
        let per_search = (60 / searches.len()).min(30);
        for search in searches {
            let mut url = Url::parse("https://osu.ppy.sh/api/v2/beatmapsets/search").unwrap();
            let expected_genre = match &search {
                Search::Genre { genre, .. } => Some(*genre),
                Search::Term { .. } => None,
            };
            let reference = match search {
                Search::Term {
                    query,
                    evidence,
                    reason,
                } => {
                    let term = normalized(&query);
                    if query.trim().is_empty()
                        || query.chars().count() > 150
                        || term.chars().count() < 2
                        || evidence.trim().is_empty()
                        || evidence.chars().count() > 240
                        || !article.contains(evidence.trim())
                        || reason.trim().is_empty()
                    {
                        continue;
                    }
                    url.query_pairs_mut().append_pair("q", query.trim());
                    Some((term, evidence))
                }
                Search::Genre { genre, reason } => {
                    if ![2, 3, 4, 5, 7, 9, 10, 11, 12, 13, 14].contains(&genre)
                        || reason.trim().is_empty()
                    {
                        continue;
                    }
                    url.query_pairs_mut().append_pair("g", &genre.to_string());
                    None
                }
            };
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
            let mut found = 0;
            for value in sets {
                if found >= per_search {
                    break;
                }
                if expected_genre.is_some_and(|genre| {
                    value.get("genre_id").and_then(serde_json::Value::as_u64) != Some(genre as u64)
                }) {
                    continue;
                }
                if reference
                    .as_ref()
                    .is_some_and(|(term, _)| !matches_reference(value, term))
                {
                    continue;
                }
                if let Some(track) = safe_track(value) {
                    if let std::collections::hash_map::Entry::Vacant(entry) =
                        candidates.entry(track.id)
                    {
                        let metadata = |key: &str, limit| {
                            value
                                .get(key)
                                .and_then(serde_json::Value::as_str)
                                .map(|text| text.chars().take(limit).collect())
                        };
                        entry.insert(Candidate {
                            track,
                            source: metadata("source", 240),
                            tags: metadata("tags", 400),
                            evidence: reference.as_ref().map(|(_, evidence)| evidence.clone()),
                        });
                        found += 1;
                    }
                }
            }
        }
        if candidates.is_empty() {
            return Err("NO_TRACKS_FOUND".to_owned());
        }
        if candidates.len() == 1 {
            return Ok(candidates
                .into_values()
                .map(|candidate| candidate.track)
                .collect());
        }
        let verified: Vec<_> = candidates.values().collect();
        let candidates_json =
            serde_json::to_string(&verified).map_err(|_| "REQUEST_FAILED".to_owned())?;
        let ranking = run_playlist_prompt(
            model,
            format!(
                "{}記事: {article}\n候補: {candidates_json}",
                PLAYLIST_RANKING_INSTRUCTIONS.trim_end()
            ),
        )
        .await?
        .text;
        let ids: Vec<u64> =
            serde_json::from_str(&ranking).map_err(|_| "INVALID_PLAYLIST".to_owned())?;
        let valid: HashSet<u64> = verified
            .iter()
            .map(|candidate| candidate.track.id)
            .collect();
        if ids.is_empty()
            || ids.iter().any(|id| !valid.contains(id))
            || ids.iter().copied().collect::<HashSet<_>>().len() != ids.len()
        {
            return Err("INVALID_PLAYLIST".to_owned());
        }
        let tracks: Vec<_> = ids
            .into_iter()
            .map(|id| candidates.remove(&id).unwrap().track)
            .collect();
        Ok(tracks)
    };
    match cache.select(key, selection).await {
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
