use futures_util::StreamExt;
use serde::Serialize;
use std::{
    collections::{BTreeMap, VecDeque},
    fs,
    io::{Cursor, Read},
    path::{Component, Path},
    sync::{Mutex, OnceLock},
    time::Duration,
};
use tauri::{AppHandle, Manager};
use url::Url;
use zip::ZipArchive;

const MAX_ARCHIVE: usize = 64 * 1024 * 1024;
const MAX_AUDIO: u64 = 32 * 1024 * 1024;
const MAX_VIDEO: u64 = 32 * 1024 * 1024;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Section {
    start_ms: f64,
    end_ms: Option<f64>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Timeline {
    preview_ms: Option<f64>,
    bookmarks_ms: Vec<f64>,
    kiai: Vec<Section>,
    breaks: Vec<Section>,
    video_start_ms: Option<f64>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TrackMedia {
    audio_path: String,
    audio_type: String,
    video_path: Option<String>,
    video_type: Option<String>,
    timeline: Timeline,
}

struct Beatmap {
    audio: String,
    video: Option<String>,
    timeline: Timeline,
}

static MEDIA_CACHE: OnceLock<Mutex<VecDeque<(u64, TrackMedia)>>> = OnceLock::new();

fn cached_media(id: u64) -> Option<TrackMedia> {
    let mut cache = MEDIA_CACHE.get_or_init(Default::default).lock().ok()?;
    let index = cache.iter().position(|(cached_id, media)| {
        *cached_id == id && Path::new(&media.audio_path).is_file()
    })?;
    let item = cache.remove(index)?;
    let result = item.1.clone();
    cache.push_front(item);
    Some(result)
}

fn cache_media(id: u64, media: TrackMedia) {
    let Ok(mut cache) = MEDIA_CACHE.get_or_init(Default::default).lock() else {
        return;
    };
    cache.retain(|(cached_id, _)| *cached_id != id);
    cache.push_front((id, media));
    while cache.len() > 4 {
        if let Some((_, expired)) = cache.pop_back() {
            let _ = fs::remove_file(expired.audio_path);
            if let Some(path) = expired.video_path {
                let _ = fs::remove_file(path);
            }
        }
    }
}

fn media_type(path: &str, video: bool) -> Option<&'static str> {
    match (
        path.rsplit('.').next()?.to_ascii_lowercase().as_str(),
        video,
    ) {
        ("mp3", false) => Some("audio/mpeg"),
        ("ogg", false) => Some("audio/ogg"),
        ("wav", false) => Some("audio/wav"),
        ("mp4", true) => Some("video/mp4"),
        ("webm", true) => Some("video/webm"),
        ("ogv", true) => Some("video/ogg"),
        _ => None,
    }
}

fn relative(map: &str, member: &str) -> Result<String, String> {
    let dir = Path::new(map).parent().unwrap_or_else(|| Path::new(""));
    let clean = member.trim().replace('\\', "/");
    let path = Path::new(&clean);
    if path.components().any(|part| {
        matches!(
            part,
            Component::ParentDir | Component::CurDir | Component::RootDir | Component::Prefix(_)
        )
    }) {
        return Err("INVALID_BEATMAP_PATH".to_owned());
    }
    let joined = dir.join(path);
    Ok(joined
        .components()
        .filter_map(|part| match part {
            Component::Normal(v) => Some(v.to_string_lossy().into_owned()),
            _ => None,
        })
        .collect::<Vec<_>>()
        .join("/"))
}

fn parse_beatmap(filename: &str, text: &str) -> Result<Beatmap, String> {
    let mut audio = None;
    let mut preview = None;
    let mut bookmarks = Vec::new();
    let mut effects = BTreeMap::<i64, bool>::new();
    let mut breaks = Vec::new();
    let mut video = None;
    let mut video_start = None;
    let mut section = "";
    for raw in text.lines() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with("//") {
            continue;
        }
        if line.starts_with('[') && line.ends_with(']') {
            section = line;
            continue;
        }
        let (key, value) = line.split_once(':').unwrap_or(("", ""));
        if section == "[General]" && key.trim() == "AudioFilename" {
            audio = Some(relative(filename, value.trim())?);
        }
        if section == "[General]" && key.trim() == "PreviewTime" {
            preview = value
                .trim()
                .parse::<f64>()
                .ok()
                .filter(|v| v.is_finite() && *v >= 0.0);
        }
        if section == "[Editor]" && key.trim() == "Bookmarks" {
            bookmarks = value
                .split(',')
                .filter_map(|v| v.trim().parse::<f64>().ok())
                .filter(|v| v.is_finite() && *v >= 0.0)
                .collect();
        }
        if section == "[TimingPoints]" {
            let fields: Vec<_> = line.split(',').collect();
            if let (Some(time), Some(flags)) = (
                fields.first().and_then(|v| v.parse::<i64>().ok()),
                fields.get(7).and_then(|v| v.parse::<u32>().ok()),
            ) {
                effects.insert(time, flags & 1 != 0);
            }
        }
        if section == "[Events]" {
            let fields: Vec<_> = line.split(',').collect();
            if fields.len() >= 3 && (fields[0] == "2" || fields[0] == "Break") {
                if let (Ok(start), Ok(end)) = (fields[1].parse::<f64>(), fields[2].parse::<f64>()) {
                    if end > start {
                        breaks.push(Section {
                            start_ms: start,
                            end_ms: Some(end),
                        });
                    }
                }
            }
            if video.is_none() && fields.len() >= 3 && (fields[0] == "1" || fields[0] == "Video") {
                if let Ok(time) = fields[1].parse::<f64>() {
                    let raw_name = fields[2..].join(",");
                    let name = raw_name.trim().trim_matches('"');
                    video = Some(relative(filename, name)?);
                    video_start = Some(time);
                }
            }
        }
    }
    let audio = audio.ok_or_else(|| "NO_BEATMAP_AUDIO".to_owned())?;
    let mut kiai = Vec::new();
    let mut active: Option<i64> = None;
    for (time, on) in effects {
        if on && active.is_none() {
            active = Some(time);
        }
        if !on {
            if let Some(start) = active.take() {
                kiai.push(Section {
                    start_ms: start as f64,
                    end_ms: Some(time as f64),
                });
            }
        }
    }
    if let Some(start) = active {
        kiai.push(Section {
            start_ms: start as f64,
            end_ms: None,
        });
    }
    Ok(Beatmap {
        audio,
        video,
        timeline: Timeline {
            preview_ms: preview,
            bookmarks_ms: bookmarks,
            kiai,
            breaks,
            video_start_ms: video_start,
        },
    })
}

fn extract(archive: &[u8], cache: &Path, id: u64) -> Result<TrackMedia, String> {
    let mut zip =
        ZipArchive::new(Cursor::new(archive)).map_err(|_| "INVALID_BEATMAP_ARCHIVE".to_owned())?;
    let mut maps = Vec::new();
    let mut members = BTreeMap::<String, u64>::new();
    let mut map_bytes = 0u64;
    for index in 0..zip.len() {
        let file = zip
            .by_index(index)
            .map_err(|_| "INVALID_BEATMAP_ARCHIVE".to_owned())?;
        let name = file.name().replace('\\', "/");
        if name.split('/').any(|part| part == "..") || name.starts_with('/') {
            return Err("INVALID_BEATMAP_PATH".to_owned());
        }
        if name.to_ascii_lowercase().ends_with(".osu") {
            map_bytes = map_bytes.saturating_add(file.size());
            if map_bytes > 8 * 1024 * 1024 {
                return Err("BEATMAP_TOO_LARGE".to_owned());
            }
            maps.push(name);
        } else if media_type(&name, false).is_some() || media_type(&name, true).is_some() {
            members.insert(name, file.size());
        }
    }
    if maps.is_empty() {
        return Err("NO_BEATMAPS".to_owned());
    }
    let mut beatmaps = Vec::new();
    for name in maps {
        let file = zip
            .by_name(&name)
            .map_err(|_| "INVALID_BEATMAP_ARCHIVE".to_owned())?;
        let mut bytes = Vec::with_capacity(file.size() as usize);
        file.take(8 * 1024 * 1024 + 1)
            .read_to_end(&mut bytes)
            .map_err(|_| "INVALID_BEATMAP_ARCHIVE".to_owned())?;
        if bytes.len() > 8 * 1024 * 1024 {
            return Err("BEATMAP_TOO_LARGE".to_owned());
        }
        let text = String::from_utf8_lossy(&bytes);
        beatmaps.push(parse_beatmap(&name, &text)?);
    }
    let audios: std::collections::HashSet<_> =
        beatmaps.iter().map(|map| map.audio.clone()).collect();
    if audios.len() != 1 {
        return Err("AMBIGUOUS_BEATMAP_AUDIO".to_owned());
    }
    let audio = audios
        .into_iter()
        .next()
        .ok_or_else(|| "NO_BEATMAP_AUDIO".to_owned())?;
    let audio_type = media_type(&audio, false).ok_or_else(|| "UNSUPPORTED_AUDIO".to_owned())?;
    if !members
        .get(&audio)
        .is_some_and(|size| *size > 0 && *size <= MAX_AUDIO)
    {
        return Err("AUDIO_TOO_LARGE".to_owned());
    }
    let mut merged = Timeline {
        preview_ms: None,
        bookmarks_ms: Vec::new(),
        kiai: Vec::new(),
        breaks: Vec::new(),
        video_start_ms: None,
    };
    let mut videos = Vec::new();
    for map in &beatmaps {
        if merged.preview_ms.is_none() {
            merged.preview_ms = map.timeline.preview_ms;
        }
        merged
            .bookmarks_ms
            .extend(map.timeline.bookmarks_ms.iter().copied());
        merged.kiai.extend(map.timeline.kiai.clone());
        merged.breaks.extend(map.timeline.breaks.clone());
        if let Some(path) = &map.video {
            videos.push((path, map.timeline.video_start_ms));
        }
    }
    merged.bookmarks_ms.sort_by(f64::total_cmp);
    merged.bookmarks_ms.dedup();
    merged
        .kiai
        .sort_by(|a, b| a.start_ms.total_cmp(&b.start_ms));
    merged
        .breaks
        .sort_by(|a, b| a.start_ms.total_cmp(&b.start_ms));
    fs::create_dir_all(cache).map_err(|_| "MEDIA_CACHE_FAILED".to_owned())?;
    let audio_bytes = read_member(&mut zip, &audio, MAX_AUDIO)?;
    let audio_path = cache.join(format!(
        "{id}.{}",
        audio.rsplit('.').next().unwrap_or("bin")
    ));
    fs::write(&audio_path, audio_bytes).map_err(|_| "MEDIA_CACHE_FAILED".to_owned())?;
    let mut video_path = None;
    let mut video_type = None;
    for (path, start) in videos {
        let Some(kind) = media_type(path, true) else {
            continue;
        };
        if !members
            .get(path)
            .is_some_and(|size| *size > 0 && *size <= MAX_VIDEO)
        {
            continue;
        }
        let bytes = read_member(&mut zip, path, MAX_VIDEO)?;
        let saved = cache.join(format!(
            "{id}.{}",
            path.rsplit('.').next().unwrap_or("video")
        ));
        fs::write(&saved, bytes).map_err(|_| "MEDIA_CACHE_FAILED".to_owned())?;
        video_path = Some(saved.to_string_lossy().into_owned());
        video_type = Some(kind);
        merged.video_start_ms = start;
        break;
    }
    Ok(TrackMedia {
        audio_path: audio_path.to_string_lossy().into_owned(),
        audio_type: audio_type.to_owned(),
        video_path,
        video_type: video_type.map(str::to_owned),
        timeline: merged,
    })
}

fn read_member(
    zip: &mut ZipArchive<Cursor<&[u8]>>,
    path: &str,
    limit: u64,
) -> Result<Vec<u8>, String> {
    let file = zip.by_name(path).map_err(|_| "MISSING_MEDIA".to_owned())?;
    if file.size() > limit {
        return Err("MEDIA_TOO_LARGE".to_owned());
    }
    let mut bytes = Vec::with_capacity(file.size() as usize);
    file.take(limit + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "MEDIA_READ_FAILED".to_owned())?;
    if bytes.is_empty() || bytes.len() as u64 > limit {
        return Err("MEDIA_TOO_LARGE".to_owned());
    }
    Ok(bytes)
}

#[tauri::command]
pub(crate) async fn load_track_media(
    app: AppHandle,
    state: tauri::State<'_, crate::playback::PlaybackState>,
    request_id: String,
    id: u64,
) -> Result<TrackMedia, String> {
    if id == 0 {
        return Err("INVALID_TRACK".to_owned());
    }
    tauri::async_runtime::spawn_blocking(crate::osu::require_player_login)
        .await
        .map_err(|_| "OSU_SIGN_IN_REQUIRED".to_owned())??;
    state.selected_track(&request_id, id)?;
    if let Some(media) = cached_media(id) {
        return Ok(media);
    }
    let url = Url::parse(&format!("https://osu.direct/api/d/{id}"))
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    let client = reqwest_13::Client::builder()
        .timeout(Duration::from_secs(45))
        .redirect(reqwest_13::redirect::Policy::limited(5))
        .build()
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    let response = client
        .get(url)
        .send()
        .await
        .map_err(|_| "BEATMAP_DOWNLOAD_FAILED".to_owned())?
        .error_for_status()
        .map_err(|_| "BEATMAP_DOWNLOAD_FAILED".to_owned())?;
    if response
        .content_length()
        .is_some_and(|n| n > MAX_ARCHIVE as u64)
    {
        return Err("BEATMAP_TOO_LARGE".to_owned());
    }
    let mut stream = response.bytes_stream();
    let mut bytes = Vec::new();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|_| "BEATMAP_DOWNLOAD_FAILED".to_owned())?;
        if bytes.len().saturating_add(chunk.len()) > MAX_ARCHIVE {
            return Err("BEATMAP_TOO_LARGE".to_owned());
        }
        bytes.extend_from_slice(&chunk);
    }
    let cache = app
        .path()
        .app_cache_dir()
        .map_err(|_| "MEDIA_CACHE_FAILED".to_owned())?
        .join("soundtrack");
    let media = tauri::async_runtime::spawn_blocking(move || extract(&bytes, &cache, id))
        .await
        .map_err(|_| "MEDIA_EXTRACTION_FAILED".to_owned())??;
    cache_media(id, media.clone());
    Ok(media)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn reads_the_whole_archive_audio_and_the_beatmap_timeline() {
        let audio = vec![0x42; 60_000];
        let map = "[General]\nAudioFilename: song.mp3\nPreviewTime: 30000\n[Editor]\nBookmarks: 6000,42000\n[TimingPoints]\n6000,500,4,2,0,100,1,1\n9000,500,4,2,0,100,1,0\n[Events]\n2,11000,14000";
        let mut writer = zip::ZipWriter::new(Cursor::new(Vec::new()));
        let options = zip::write::SimpleFileOptions::default();
        writer.start_file("set/map.osu", options).unwrap();
        writer.write_all(map.as_bytes()).unwrap();
        writer.start_file("set/song.mp3", options).unwrap();
        writer.write_all(&audio).unwrap();
        let archive = writer.finish().unwrap().into_inner();
        let mut zip = ZipArchive::new(Cursor::new(archive.as_slice())).unwrap();
        let data = read_member(&mut zip, "set/map.osu", 8 * 1024 * 1024).unwrap();
        let beatmap = parse_beatmap("set/map.osu", std::str::from_utf8(&data).unwrap()).unwrap();
        assert_eq!(
            read_member(&mut zip, &beatmap.audio, MAX_AUDIO).unwrap(),
            audio
        );
        assert_eq!(beatmap.timeline.preview_ms, Some(30_000.0));
        assert_eq!(beatmap.timeline.bookmarks_ms, [6_000.0, 42_000.0]);
        assert_eq!(beatmap.timeline.kiai[0].end_ms, Some(9_000.0));
        assert_eq!(beatmap.timeline.breaks[0].start_ms, 11_000.0);
    }
}
