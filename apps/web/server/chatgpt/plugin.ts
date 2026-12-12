import type { IncomingMessage, ServerResponse } from "node:http";
import { loadEnv, type Plugin, type ViteDevServer, type PreviewServer } from "vite-plus";
import { getChatGptAvatar } from "./avatar";
import {
  deleteCredential,
  getUsableCredential,
  readCredential,
  revokeCredential,
} from "@bikkuri/chatgpt/credentials";
import { readJson } from "../read-json";
import { respondError, respondJson } from "./http";
import { createAuthorizationUrl, handleCallback } from "./oauth";
import { listModels, runPrompt } from "./responses";
import { isAllowedOrigin, validateChatMessages } from "./validation";

function createMiddleware(server: ViteDevServer | PreviewServer, preview: boolean) {
  return async (
    request: IncomingMessage,
    response: ServerResponse,
    next: (error?: Error) => void,
  ) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    const callback = url.pathname === "/auth/callback" && request.method === "GET";
    if (!callback && !url.pathname.startsWith("/api/chatgpt/")) return next();
    const address = server.httpServer?.address();
    if (
      preview ||
      request.headers["x-forwarded-proto"] !== undefined ||
      !address ||
      typeof address === "string"
    ) {
      return respondError(response, 403, "local_only");
    }
    const { port } = address;
    if (callback) return handleCallback(request, response, port);
    if (!isAllowedOrigin(request.headers.host, request.headers.origin, request.method, port)) {
      respondError(response, 403, "Local requests must come from this bikkuri.blog window.");
      return;
    }

    try {
      if (url.pathname === "/api/chatgpt/session" && request.method === "GET") {
        const credential = await readCredential();
        respondJson(response, 200, {
          connected: Boolean(credential),
          email: credential?.email ?? null,
          canRunPrompts: Boolean(credential?.scopes.includes("chatgpt.tokens.use.direct")),
        });
        return;
      }
      if (url.pathname === "/api/chatgpt/avatar" && request.method === "GET") {
        const credential = await readCredential();
        if (!credential) return respondError(response, 401, "ChatGPT sign-in required.");
        const active = credential.expiresAt > Date.now() ? credential : await getUsableCredential();
        return respondJson(response, 200, { url: await getChatGptAvatar(active) });
      }
      if (url.pathname === "/api/chatgpt/sign-in" && request.method === "POST") {
        respondJson(response, 200, {
          authorizationUrl: await createAuthorizationUrl(port, request.headers.host),
        });
        return;
      }
      if (url.pathname === "/api/chatgpt/sign-out" && request.method === "POST") {
        const credential = await readCredential();
        const remoteRevocationConfirmed = credential ? await revokeCredential(credential) : true;
        await deleteCredential();
        respondJson(response, 200, { connected: false, remoteRevocationConfirmed });
        return;
      }
      if (url.pathname === "/api/chatgpt/models" && request.method === "GET") {
        respondJson(response, 200, { models: await listModels() });
        return;
      }
      if (url.pathname === "/api/chatgpt/responses" && request.method === "POST") {
        const body = await readJson(request).catch(() => null);
        if (typeof body?.model !== "string" || body.model.length > 200) {
          respondError(response, 400, "Choose a valid model.");
          return;
        }
        const validation = validateChatMessages(body.messages);
        if (!validation.ok) {
          respondError(response, 400, validation.error);
          return;
        }
        respondJson(response, 200, { result: await runPrompt(body.model, validation.messages) });
        return;
      }
      respondError(response, 404, "Unknown ChatGPT operation.");
    } catch {
      respondError(response, 502, "chatgpt_request_failed");
    }
  };
}

export function chatgptLocalApi(): Plugin {
  let tailnetPreview = false;
  return {
    name: "bikkuri-chatgpt-local-api",
    configResolved({ envDir, mode }) {
      tailnetPreview = Boolean(loadEnv(mode, envDir, "BIKKURI_").BIKKURI_TAILNET_ORIGIN);
    },
    configureServer(server) {
      server.middlewares.use(createMiddleware(server, tailnetPreview));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createMiddleware(server, tailnetPreview));
    },
  };
}
