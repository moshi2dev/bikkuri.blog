import type { IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { Plugin } from "vite";
import { deleteCredential, readCredential, revokeCredential } from "@bikkuri/chatgpt/credentials";
import { readJson, RequestError, respondError, respondJson } from "./http.ts";
import { createAuthorizationUrl, handleCallback } from "./oauth.ts";
import { listModels, runPrompt } from "./responses.ts";
import { isAllowedOrigin, isTauriOrigin, validateChatMessages } from "./validation.ts";
import { ERROR_CODES, isErrorCode } from "../../src/lib/errors.ts";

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
    const origin = request.headers.origin;
    if (
      request.headers.host === `127.0.0.1:${port}` &&
      typeof origin === "string" &&
      isTauriOrigin(origin)
    ) {
      response.setHeader("access-control-allow-origin", origin);
      response.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
      response.setHeader("access-control-allow-headers", "content-type");
      response.setHeader("vary", "Origin");
      if (request.method === "OPTIONS") {
        response.writeHead(204);
        response.end();
        return;
      }
    }
    if (url.pathname === "/auth/callback" && request.method === "GET") {
      await handleCallback(request, response, port);
      return;
    }
    if (!url.pathname.startsWith("/api/chatgpt/")) {
      next();
      return;
    }
    if (!isAllowedOrigin(request.headers.host, request.headers.origin, request.method, port)) {
      respondError(response, 403, ERROR_CODES.REQUEST_FAILED);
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
      if (url.pathname === "/api/chatgpt/sign-in" && request.method === "POST") {
        const body = await readJson(request);
        if (body.returnToDesktop !== undefined && typeof body.returnToDesktop !== "boolean") {
          respondError(response, 400, ERROR_CODES.INVALID_REQUEST);
          return;
        }
        respondJson(response, 200, {
          authorizationUrl: await createAuthorizationUrl(port, body.returnToDesktop === true),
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
          respondError(response, 400, ERROR_CODES.INVALID_REQUEST);
          return;
        }
        if (body.webSearch !== undefined && typeof body.webSearch !== "boolean") {
          respondError(response, 400, ERROR_CODES.INVALID_REQUEST);
          return;
        }
        const validation = validateChatMessages(body.messages);
        if (!validation.ok) {
          respondError(response, 400, validation.error);
          return;
        }
        respondJson(response, 200, {
          result: await runPrompt(body.model, validation.messages, body.webSearch !== false),
        });
        return;
      }
      respondError(response, 404, ERROR_CODES.INVALID_REQUEST);
    } catch (error) {
      if (error instanceof RequestError) {
        respondError(response, error.status, error.message);
        return;
      }
      const code =
        error instanceof Error && isErrorCode(error.message)
          ? error.message
          : ERROR_CODES.REQUEST_FAILED;
      respondError(response, 502, code);
    }
  };
}

export function createChatgptRequestHandler(port: number | (() => number)) {
  const middleware = createMiddleware(typeof port === "number" ? () => port : port);
  return (request: IncomingMessage, response: ServerResponse) =>
    new Promise<boolean>((resolve, reject) => {
      void middleware(request, response, () => resolve(false)).then(() => resolve(true), reject);
    });
}

export function chatgptLocalApi(): Plugin {
  return {
    name: "bikkuri-chatgpt-local-api",
    configureServer(server) {
      server.middlewares.use(
        createMiddleware(() =>
          getBoundPort(server.httpServer?.address() ?? null, server.config.server.port ?? 5173),
        ),
      );
    },
    configurePreviewServer(server) {
      server.middlewares.use(
        createMiddleware(() =>
          getBoundPort(server.httpServer.address(), server.config.preview.port ?? 4173),
        ),
      );
    },
  };
}
