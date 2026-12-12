import type { IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { Plugin } from "vite";
import { loadEnv } from "vite-plus";
import { getChatGptAvatar } from "./avatar";
import {
  deleteCredential,
  getUsableCredential,
  readCredential,
  revokeCredential,
} from "./credentials";
import { readJson, respondError, respondJson } from "./http";
import { createAuthorizationUrl, handleCallback } from "./oauth";
import { listModels, runPrompt } from "./responses";
import { isAllowedOrigin, validateChatMessages } from "./validation";

function getBoundPort(address: AddressInfo | string | null, fallbackPort: number) {
  return typeof address === "object" && address ? address.port : fallbackPort;
}

function createMiddleware(getPort: () => number) {
  return async (
    request: IncomingMessage,
    response: ServerResponse,
    next: (error?: Error) => void,
  ) => {
    const port = getPort();
    const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
    if (url.pathname === "/auth/callback" && request.method === "GET") {
      await handleCallback(request, response, port);
      return;
    }
    if (!url.pathname.startsWith("/api/chatgpt/")) {
      next();
      return;
    }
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
        const body = await readJson(request);
        if (typeof body.model !== "string" || body.model.length > 200) {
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
    } catch (error) {
      const message = error instanceof Error ? error.message : "ChatGPT request failed.";
      respondError(response, 502, message);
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
      server.middlewares.use(
        createMiddleware(() =>
          getBoundPort(server.httpServer?.address() ?? null, server.config.server.port ?? 5173),
        ),
      );
    },
    configurePreviewServer(server) {
      if (tailnetPreview) {
        server.middlewares.use((request, response, next) => {
          const { pathname } = new URL(request.url ?? "/", "http://localhost");
          if (!pathname.startsWith("/api/chatgpt/") && pathname !== "/auth/callback") return next();
          respondError(response, 403, "ChatGPT is only available on the local development server.");
        });
        return;
      }
      server.middlewares.use(
        createMiddleware(() =>
          getBoundPort(server.httpServer.address(), server.config.preview.port ?? 4173),
        ),
      );
    },
  };
}
