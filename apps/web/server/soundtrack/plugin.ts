import type { Plugin } from "vite-plus";
import { demoArticles } from "../../src/soundtrack/demo";
import { registerLocalApi } from "../auth/local-api";
import { localOrigin, matchesOrigin } from "../auth/security";
import { ChatGptPromptAccessError } from "../chatgpt/credentials";
import { downloadAudio } from "./archive";
import { audioResponse } from "./audio";
import { NoPpTrackError, selectTrack } from "./select";

const apiPath = "/api/soundtrack";

export function soundtrackDemo(): Plugin {
  const selections = new Map<string, ReturnType<typeof selectTrack>>();
  const audio = new Map<number, ReturnType<typeof downloadAudio>>();

  function select(id: string, article: (typeof demoArticles)[number]) {
    const pending =
      selections.get(id) ??
      selectTrack(article).catch((error: unknown) => {
        selections.delete(id);
        throw error;
      });
    selections.set(id, pending);
    return pending;
  }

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

  const register: Parameters<typeof registerLocalApi>[2] = async (method, url, headers, port) => {
    const origin = localOrigin(headers.host, port);
    const json = (data: unknown, status = 200) =>
      Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
    if (!origin || !matchesOrigin(headers, method, new URL(origin))) {
      return json({ error: "invalid_origin" }, 403);
    }
    const [id, operation, extra] = url.pathname.slice(apiPath.length + 1).split("/");
    const article = demoArticles.find((item) => item.id === id);
    if (!article || extra !== undefined) return json({ error: "not_found" }, 404);
    try {
      if (method === "POST" && operation === undefined) return json(await select(id, article));
      if (method === "GET" && operation === "audio") {
        const selection = await selections.get(id);
        if (!selection) return json({ error: "not_selected" }, 404);
        return audioResponse(await load(selection.id), headers.range);
      }
    } catch (error) {
      if (error instanceof ChatGptPromptAccessError)
        return json({ error: "chatgpt_required" }, 409);
      if (error instanceof NoPpTrackError) return json({ error: "no_pp_track" }, 404);
      return json({ error: "soundtrack_failed" }, 502);
    }
    return json({ error: "not_found" }, 404);
  };

  return {
    name: "bikkuri-soundtrack-demo",
    configureServer: (server) => registerLocalApi(server, apiPath, register),
    configurePreviewServer: (server) => registerLocalApi(server, apiPath, register),
  };
}
