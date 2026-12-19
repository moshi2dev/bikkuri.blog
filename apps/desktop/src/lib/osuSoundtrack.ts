import { useQueryClient } from "@tanstack/vue-query";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { osuProfile } from "./osu";
import { isWeb } from "./platform";
import { webRequest } from "./webRequest";

export type Track = { id: number; title: string; artist: string; cover?: string | null };

export function useSelectPlaylist() {
  const client = useQueryClient();
  return (requestId: string, model: string, text: string) => {
    const article = Array.from(text).slice(0, 20_000).join("");
    if (!isWeb) return invoke<Track[]>("select_playlist", { requestId, model, article });
    // 記事を開き直したときは選曲中の処理やその結果を共有する。
    return client.fetchQuery<Track[]>({
      queryKey: ["osu-playlist", osuProfile.value?.id, model, article],
      queryFn: async () => {
        const response = await webRequest("/api/osu/playlist", { model, article });
        return response.json();
      },
      staleTime: Infinity,
      retry: false,
    });
  };
}

export async function loadTrackAudio(requestId: string, id: number) {
  if (isWeb) return `https://osu.direct/api/media/audio/set/${id}`;
  return convertFileSrc(await invoke<string>("load_track_audio", { requestId, id }));
}
