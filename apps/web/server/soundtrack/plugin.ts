import { loadEnv, type Plugin } from "vite-plus";
import { registerLocalApi } from "../auth/local-api";
import { localOrigin, matchesOrigin } from "../auth/security";
import { ChatGptPromptAccessError, getUsableCredential } from "../chatgpt/credentials";
import { readJson } from "../chatgpt/http";
import { listModels } from "../chatgpt/responses";
import { authPath, readOsuConfig } from "../osu/oauth";
import { cookieValue, osuSessions, sessionCookie } from "../osu/sessions";
import { downloadAudio } from "./archive";
import { audioResponse } from "./audio";
import { askChatGpt, generateArticle, InvalidArticleError } from "./generate";
import { createPlaybackJobs, waitForSelection } from "./playback-jobs";
import { NoPpTrackError, selectTrack } from "./select";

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
    return pending;
  }

  const handler: Parameters<typeof registerLocalApi>[2] = async (
    method,
    url,
    headers,
    port,
    request,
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
      const credential = await getUsableCredential();
      if (!config || !sessions) return json({ error: "osu_not_configured" }, 503);
      if (config.redirectUri.origin !== origin) return json({ error: "osu_origin_mismatch" }, 403);
      const profile = await sessions.read(cookieValue(headers, sessionCookie));
      if (!profile) return json({ error: "osu_required" }, 401);
      const owner = `${credential.subject}\0${profile.id}`;

      const route = url.pathname.slice(apiPath.length + 1);
      const match = /^articles\/([0-9a-f-]{36})(?:\/(select|audio))?$/.exec(route);
      if (!match) return json({ error: "not_found" }, 404);
      const [, id, action] = match;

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
          const model = input?.model;
          if (
            typeof model !== "string" ||
            !model ||
            !(await listModels()).some(({ slug }) => slug === model)
          ) {
            entry.selected.resolve(null);
            return json({ error: "invalid_model" }, 400);
          }
          const article = await generateArticle(topic, askChatGpt(model));
          entry.generated = { article, model };
          return json({ article }, 201);
        } catch (error) {
          entry.selected.resolve(null);
          throw error;
        }
      }
      if (method === "POST" && action === "select") {
        const entry = jobFor(id, owner, false);
        if (!entry?.generated) return json({ error: "article_not_found" }, 404);
        if (entry.selecting) return json({ error: "selection_in_progress" }, 409);
        entry.selecting = true;
        try {
          const track = await selectTrack(
            entry.generated.article,
            config,
            askChatGpt(entry.generated.model),
          );
          entry.selected.resolve(track);
          return json(track);
        } catch (error) {
          entry.selected.resolve(null);
          throw error;
        }
      }
      if (method === "GET" && action === "audio") {
        const entry = jobFor(id, owner, true);
        const selection =
          entry && (await waitForSelection(entry.selected.promise, AbortSignal.timeout(240_000)));
        if (!selection) return json({ error: "not_selected" }, 404);
        return audioResponse(await load(selection.id), headers.range);
      }
      return json({ error: "not_found" }, 404);
    } catch (error) {
      if (error instanceof ChatGptPromptAccessError)
        return json({ error: "chatgpt_required" }, 401);
      if (error instanceof NoPpTrackError) return json({ error: "no_pp_track" }, 422);
      if (error instanceof InvalidArticleError) return json({ error: "invalid_article" }, 502);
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
