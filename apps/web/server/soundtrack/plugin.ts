import { loadEnv, type Plugin } from "vite-plus";
import { registerLocalApi } from "../auth/local-api";
import { localOrigin, matchesOrigin } from "../auth/security";
import { ChatGptPromptAccessError, getUsableCredential } from "../chatgpt/credentials";
import { readJson } from "../chatgpt/http";
import { listModels, researchTopic, WebResearchError } from "../chatgpt/responses";
import { authPath, readOsuConfig } from "../osu/oauth";
import { cookieValue, osuSessions, sessionCookie } from "../osu/sessions";
import { downloadAudio } from "./archive";
import { articleEvents } from "./article-events";
import { askChatGpt, generateArticle, InvalidArticleError } from "./generate";
import { mediaResponse } from "./media-response";
import { createPlaybackJobs, waitForSelection } from "./playback-jobs";
import { NoTracksError, planMusicQueries, selectPlaylist } from "./select";

const apiPath = `${authPath}/soundtrack`;

export function soundtrackDemo(): Plugin {
  let config: ReturnType<typeof readOsuConfig>;
  let sessions: ReturnType<typeof osuSessions> | undefined;
  let tailnetPreview = false;
  const jobFor = createPlaybackJobs();
  const audio = new Map<number, ReturnType<typeof downloadAudio>>();

  function load(id: number) {
    const pending =
      audio.get(id) ??
      downloadAudio(id).catch((error: unknown) => {
        audio.delete(id);
        throw error;
      });
    audio.set(id, pending);
    if (audio.size > 4) {
      const oldest = audio.keys().next();
      if (!oldest.done) audio.delete(oldest.value);
    }
    return pending;
  }

  const handler: Parameters<typeof registerLocalApi>[2] = async (
    method,
    url,
    headers,
    port,
    request,
    signal,
  ) => {
    const json = (data: unknown, status = 200) =>
      Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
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
      const { subject: owner } = await getUsableCredential();

      async function musicAccess() {
        if (!config || !sessions) return json({ error: "osu_not_configured" }, 503);
        if (config.redirectUri.origin !== origin)
          return json({ error: "osu_origin_mismatch" }, 403);
        const profile = await sessions.read(cookieValue(headers, sessionCookie));
        return profile ? { config, profile } : json({ error: "osu_required" }, 401);
      }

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
        if (!entry || entry.started) return json({ error: "generation_in_progress" }, 409);
        entry.started = true;
        try {
          const input = await readJson(request).catch(() => null);
          const topic = typeof input?.topic === "string" ? input.topic.trim() : "";
          if (!topic) {
            entry.selected.resolve(null);
            return json({ error: "invalid_topic" }, 400);
          }
          if (input?.withMusic === true) {
            const access = await musicAccess();
            if (access instanceof Response) {
              entry.selected.resolve(null);
              return access;
            }
            if (entry.osuId !== undefined && entry.osuId !== access.profile.id) {
              entry.selected.resolve(null);
              return json({ error: "osu_required" }, 401);
            }
            entry.osuId = access.profile.id;
            entry.musicRequested = true;
          } else {
            entry.selected.resolve(null);
          }
          const model = input?.model;
          if (
            typeof model !== "string" ||
            !model ||
            !(await listModels()).some(({ slug }) => slug === model)
          ) {
            entry.selected.resolve(null);
            return json({ error: "invalid_model" }, 400);
          }
          return articleEvents(async (send) => {
            try {
              const research = await researchTopic(model, topic, signal);
              send({ type: "sources", sources: research.sources });
              const article = await generateArticle(
                topic,
                research.notes,
                askChatGpt(model, signal),
                send,
              );
              entry.generated = { article, model };
              send({ type: "complete" });
            } catch (error) {
              entry.selected.resolve(null);
              send({
                type: "error",
                code:
                  error instanceof WebResearchError
                    ? "web_research_failed"
                    : error instanceof InvalidArticleError
                      ? "invalid_article"
                      : "generation_failed",
              });
            }
          });
        } catch (error) {
          entry.selected.resolve(null);
          throw error;
        }
      }
      if (method === "POST" && action === "select" && trackId === undefined) {
        const entry = jobFor(id, owner, false);
        if (!entry?.generated || !entry.musicRequested)
          return json({ error: "article_not_found" }, 404);
        const access = await musicAccess();
        if (access instanceof Response) return access;
        if (entry.osuId !== access.profile.id) return json({ error: "osu_required" }, 401);
        if (entry.selecting) return json({ error: "selection_in_progress" }, 409);
        entry.selecting = true;
        try {
          const ask = askChatGpt(entry.generated.model, signal);
          const queries = await planMusicQueries(entry.generated.article, ask);
          const tracks = await selectPlaylist(entry.generated.article, queries, access.config, ask);
          entry.selected.resolve(tracks);
          return json({ tracks });
        } catch (error) {
          entry.selected.resolve(null);
          throw error;
        }
      }
      if (method === "GET" && (action === "audio" || action === "timeline" || action === "video")) {
        const access = await musicAccess();
        if (access instanceof Response) return access;
        const entry = jobFor(id, owner, true);
        if (!entry || (entry.osuId !== undefined && entry.osuId !== access.profile.id)) {
          return json({ error: "not_selected" }, 404);
        }
        entry.osuId = access.profile.id;
        const tracks = await waitForSelection(
          entry.selected.promise,
          AbortSignal.any([signal, AbortSignal.timeout(300_000)]),
        );
        const selected =
          trackId === undefined
            ? tracks?.[0]
            : tracks?.find((track) => String(track.id) === trackId);
        if (!selected) return json({ error: "not_selected" }, 404);
        const media = await load(selected.id);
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

  return {
    name: "bikkuri-generative-soundtrack",
    configResolved({ envDir, mode }) {
      config = readOsuConfig(loadEnv(mode, envDir, "OSU_"));
      sessions = config && osuSessions(config);
      tailnetPreview = Boolean(loadEnv(mode, envDir, "BIKKURI_").BIKKURI_TAILNET_ORIGIN);
    },
    configureServer: (server) => registerLocalApi(server, apiPath, handler),
    configurePreviewServer: (server) => registerLocalApi(server, apiPath, handler),
  };
}
