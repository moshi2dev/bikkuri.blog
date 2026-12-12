import type { IncomingHttpHeaders, IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { PreviewServer, ViteDevServer } from "vite-plus";

export type LocalApiHandler = (
  method: string | undefined,
  url: URL,
  headers: IncomingHttpHeaders,
  port: number,
  request: IncomingMessage,
  signal: AbortSignal,
) => Promise<Response>;

async function* readBody(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return;
      yield value;
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function registerLocalApi(
  server: ViteDevServer | PreviewServer,
  path: string,
  handler: LocalApiHandler,
) {
  server.middlewares.use((request, response, next) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (!url.pathname.startsWith(`${path}/`)) return next();
    const address = server.httpServer?.address();
    if (!address || typeof address === "string") return next();

    const controller = new AbortController();
    response.once("close", () => {
      if (!response.writableEnded) controller.abort();
    });
    void handler(request.method, url, request.headers, address.port, request, controller.signal)
      .then(async (result) => {
        if (controller.signal.aborted) return;
        result.headers.forEach((value, key) => {
          if (key !== "set-cookie") response.setHeader(key, value);
        });
        const cookies = result.headers.getSetCookie();
        if (cookies.length) response.setHeader("Set-Cookie", cookies);
        response.writeHead(result.status);
        if (!result.body) return response.end();
        response.flushHeaders();
        await pipeline(Readable.from(readBody(result.body)), response);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) next(error);
      });
  });
}
