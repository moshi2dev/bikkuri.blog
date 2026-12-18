import { invoke } from "@tauri-apps/api/core";

export type Track = { id: number; title: string; artist: string; cover?: string | null };

export function selectPlaylist(requestId: string, model: string, article: string) {
  return invoke<Track[]>("select_playlist", {
    requestId,
    model,
    article: Array.from(article).slice(0, 20_000).join(""),
  });
}

export function loadTrackAudio(requestId: string, id: number) {
  return invoke<string>("load_track_audio", { requestId, id });
}
