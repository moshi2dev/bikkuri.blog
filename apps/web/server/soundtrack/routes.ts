import type { LocalApiHandler } from "../auth/local-api";
import { localOrigin, matchesOrigin } from "../auth/security";
import { ChatGptPromptAccessError, getUsableCredential } from "@bikkuri/chatgpt/credentials";
import { authPath, type OsuConfig } from "../osu/oauth";
import { cookieValue, osuSessions, sessionCookie } from "../osu/sessions";
import { articleResponse } from "./article-response";
import { askChatGpt } from "./ask";
import { json } from "./json";
import { createMediaCache } from "./media-cache";
import { mediaResponse } from "./media-response";
import { createPlaybackJobs, waitForSelection } from "./playback-jobs";
import { planMusicQueries } from "./search-plan";
import { NoTracksError, selectPlaylist } from "./select";

export const apiPath = `${authPath}/soundtrack`;

export function createSoundtrackRoutes(
  config: OsuConfig | undefined,
  tailnetPreview: boolean,
): LocalApiHandler {
  const sessions = config && osuSessions(config);
  const jobFor = createPlaybackJobs();
  const load = createMediaCache();

  return async (method, url, headers, port, request, signal) => {
    const origin = localOrigin(headers.host, port);
    if (
      tailnetPreview ||
      headers["x-forwarded-proto"] !== undefined ||
      !origin ||
      !matchesOrigin(headers, method, new URL(origin))
    ) {
      return json({ error: "local_only" }, 403);
    }
    try {
      const credential = await getUsableCredential();
      if (!config || !sessions) return json({ error: "osu_not_configured" }, 503);
      if (config.redirectUri.origin !== origin) return json({ error: "osu_origin_mismatch" }, 403);
      const profile = await sessions.read(cookieValue(headers, sessionCookie));
      if (!profile) return json({ error: "osu_required" }, 401);
      const owner = `${credential.subject}\0${profile.id}`;

      const route = url.pathname.slice(apiPath.length + 1);
      const match =
        /^articles\/([0-9a-f-]{36})(?:\/(select|audio|timeline|video)(?:\/([1-9]\d*))?(?:\/(\d+))?)?$/.exec(
          route,
        );
      if (!match) return json({ error: "not_found" }, 404);
      const [, id, action, trackId, videoId] = match;
      if (videoId !== undefined && action !== "video") return json({ error: "not_found" }, 404);

      if (method === "POST" && action === undefined) {
        const entry = jobFor(id, owner, true);
        if (!entry || entry.state.phase !== "waiting")
          return json({ error: "generation_in_progress" }, 409);
        entry.state = { phase: "generating" };
        return await articleResponse(request, entry, signal);
      }
      if (method === "POST" && action === "select" && trackId === undefined) {
        const entry = jobFor(id, owner, false);
        if (entry?.state.phase === "selecting")
          return json({ error: "selection_in_progress" }, 409);
        if (entry?.state.phase !== "ready") return json({ error: "article_not_found" }, 404);
        const { article, model } = entry.state;
        entry.state = { phase: "selecting" };
        try {
          const ask = askChatGpt(model, signal);
          const queries = await planMusicQueries(article, ask);
          const tracks = await selectPlaylist(article, queries, config, ask, fetch, signal);
          entry.selected.resolve(tracks);
          return json({ tracks });
        } catch (error) {
          entry.selected.resolve(null);
          throw error;
        }
      }
      if (method === "GET" && (action === "audio" || action === "timeline" || action === "video")) {
        const entry = jobFor(id, owner, action === "audio" && trackId === undefined);
        if (!entry) return json({ error: "not_selected" }, 404);
        const tracks = await waitForSelection(
          entry.selected.promise,
          AbortSignal.any([signal, AbortSignal.timeout(300_000)]),
        );
        const selected =
          trackId === undefined
            ? tracks?.[0]
            : tracks?.find((track) => String(track.id) === trackId);
        if (!selected) return json({ error: "not_selected" }, 404);
        signal.throwIfAborted();
        const media = await load(selected.id);
        signal.throwIfAborted();
        if (action === "timeline") return json({ timelines: media.timelines });
        if (action === "video") {
          const video = videoId === undefined ? undefined : media.videos[Number(videoId)];
          if (!video) return json({ error: "no_video" }, 404);
          return mediaResponse(video, headers.range);
        }
        return mediaResponse(media, headers.range);
      }
      return json({ error: "not_found" }, 404);
    } catch (error) {
      if (error instanceof ChatGptPromptAccessError)
        return json({ error: "chatgpt_required" }, 401);
      if (error instanceof NoTracksError) return json({ error: "no_related_tracks" }, 422);
      return json({ error: "soundtrack_failed" }, 502);
    }
  };
}
