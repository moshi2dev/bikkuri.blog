use futures_util::StreamExt;
use std::{
    collections::{HashSet, VecDeque},
    fs,
    io::{Cursor, Read},
    path::{Component, Path},
    sync::{Mutex, OnceLock},
    time::Duration,
};
use tauri::{AppHandle, Manager};
use zip::ZipArchive;

const MAX_ARCHIVE: usize = 64 * 1024 * 1024;
const MAX_AUDIO: u64 = 32 * 1024 * 1024;
const MAX_MAPS: u64 = 8 * 1024 * 1024;

static AUDIO_CACHE: OnceLock<Mutex<VecDeque<(u64, String)>>> = OnceLock::new();

fn cached_audio(id: u64) -> Option<String> {
    let mut cache = AUDIO_CACHE.get_or_init(Default::default).lock().ok()?;
    let index = cache
        .iter()
        .position(|(cached_id, path)| *cached_id == id && Path::new(path).is_file())?;
    let item = cache.remove(index)?;
    let result = item.1.clone();
    cache.push_front(item);
    Some(result)
}

fn cache_audio(id: u64, path: String) {
    let Ok(mut cache) = AUDIO_CACHE.get_or_init(Default::default).lock() else {
        return;
    };
    cache.retain(|(cached_id, _)| *cached_id != id);
    cache.push_front((id, path));
    while cache.len() > 4 {
        if let Some((_, expired)) = cache.pop_back() {
            let _ = fs::remove_file(expired);
        }
    }
}

fn audio_member(map: &str, text: &str) -> Result<String, String> {
    let mut in_general = false;
    for line in text.lines().map(str::trim) {
        if line.starts_with('[') {
            in_general = line == "[General]";
        } else if in_general {
            if let Some(("AudioFilename", value)) =
                line.split_once(':').map(|(key, value)| (key.trim(), value))
            {
                let name = value.trim().replace('\\', "/");
                let member = Path::new(&name);
                if name.is_empty()
                    || member
                        .components()
                        .any(|part| !matches!(part, Component::Normal(_)))
                {
                    return Err("INVALID_BEATMAP_PATH".to_owned());
                }
                let dir = Path::new(map).parent().unwrap_or_else(|| Path::new(""));
                return Ok(dir.join(member).to_string_lossy().replace('\\', "/"));
            }
        }
    }
    Err("NO_BEATMAP_AUDIO".to_owned())
}

fn read_member(
    zip: &mut ZipArchive<Cursor<&[u8]>>,
    path: &str,
    limit: u64,
) -> Result<Vec<u8>, String> {
    let file = zip.by_name(path).map_err(|_| "MISSING_MEDIA".to_owned())?;
    if file.size() == 0 || file.size() > limit {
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

fn archive_audio(archive: &[u8]) -> Result<(String, Vec<u8>), String> {
    let mut zip =
        ZipArchive::new(Cursor::new(archive)).map_err(|_| "INVALID_BEATMAP_ARCHIVE".to_owned())?;
    let mut maps = Vec::new();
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
            if map_bytes > MAX_MAPS {
                return Err("BEATMAP_TOO_LARGE".to_owned());
            }
            maps.push(name);
        }
    }
    if maps.is_empty() {
        return Err("NO_BEATMAPS".to_owned());
    }
    let mut members = HashSet::new();
    for map in maps {
        let bytes = read_member(&mut zip, &map, MAX_MAPS)?;
        members.insert(audio_member(&map, &String::from_utf8_lossy(&bytes))?);
    }
    if members.len() != 1 {
        return Err("AMBIGUOUS_BEATMAP_AUDIO".to_owned());
    }
    let path = members
        .into_iter()
        .next()
        .ok_or_else(|| "NO_BEATMAP_AUDIO".to_owned())?;
    let extension = path.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    if !matches!(extension.as_str(), "mp3" | "ogg" | "wav") {
        return Err("UNSUPPORTED_AUDIO".to_owned());
    }
    Ok((extension, read_member(&mut zip, &path, MAX_AUDIO)?))
}

#[tauri::command]
pub(crate) async fn load_track_audio(
    app: AppHandle,
    state: tauri::State<'_, crate::playback::PlaybackState>,
    request_id: String,
    id: u64,
) -> Result<String, String> {
    if id == 0 {
        return Err("INVALID_TRACK".to_owned());
    }
    tauri::async_runtime::spawn_blocking(crate::osu::require_player_login)
        .await
        .map_err(|_| "OSU_SIGN_IN_REQUIRED".to_owned())??;
    state.selected_track(&request_id, id)?;
    if let Some(path) = cached_audio(id) {
        return Ok(path);
    }

    let client = reqwest_13::Client::builder()
        .timeout(Duration::from_secs(45))
        .redirect(reqwest_13::redirect::Policy::limited(5))
        .build()
        .map_err(|_| "REQUEST_FAILED".to_owned())?;
    let response = client
        .get(format!("https://osu.direct/api/d/{id}"))
        .send()
        .await
        .and_then(|response| response.error_for_status())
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
    let path = tauri::async_runtime::spawn_blocking(move || {
        let (extension, audio) = archive_audio(&bytes)?;
        fs::create_dir_all(&cache).map_err(|_| "MEDIA_CACHE_FAILED".to_owned())?;
        let path = cache.join(format!("{id}.{extension}"));
        fs::write(&path, audio).map_err(|_| "MEDIA_CACHE_FAILED".to_owned())?;
        Ok::<_, String>(path.to_string_lossy().into_owned())
    })
    .await
    .map_err(|_| "MEDIA_EXTRACTION_FAILED".to_owned())??;
    cache_audio(id, path.clone());
    Ok(path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn reads_the_whole_audio_without_parsing_events_or_extracting_video() {
        let audio = vec![0x42; 60_000];
        let mut writer = zip::ZipWriter::new(Cursor::new(Vec::new()));
        let options = zip::write::SimpleFileOptions::default();
        writer.start_file("set/map.osu", options).unwrap();
        writer
            .write_all(b"[General]\nAudioFilename: song.mp3\nPreviewTime: 30000\n[Events]\nVideo,0,\"../ignored.mp4\"")
            .unwrap();
        writer.start_file("set/song.mp3", options).unwrap();
        writer.write_all(&audio).unwrap();
        writer.start_file("set/ignored.mp4", options).unwrap();
        writer.write_all(b"not an audio file").unwrap();
        let archive = writer.finish().unwrap().into_inner();
        assert_eq!(archive_audio(&archive).unwrap(), ("mp3".to_owned(), audio));
    }
}
