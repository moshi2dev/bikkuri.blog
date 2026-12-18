import { invoke } from "@tauri-apps/api/core";

export type Track = { id: number; title: string; artist: string; cover?: string | null };
type Section = { startMs: number; endMs: number | null };
export type Timeline = {
  previewMs: number | null;
  bookmarksMs: number[];
  kiai: Section[];
  breaks: Section[];
  videoStartMs: number | null;
};
export type TrackMedia = { audioPath: string; videoPath: string | null; timeline: Timeline };

export function selectPlaylist(requestId: string, model: string, article: string) {
  return invoke<Track[]>("select_playlist", {
    requestId,
    model,
    article: Array.from(article).slice(0, 20_000).join(""),
  });
}

export function loadTrackMedia(requestId: string, id: number) {
  return invoke<TrackMedia>("load_track_media", { requestId, id });
}
