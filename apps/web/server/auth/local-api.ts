import type { IncomingHttpHeaders, IncomingMessage } from "node:http";
import type { PreviewServer, ViteDevServer } from "vite-plus";

type Handler = (
  method: string | undefined,
  url: URL,
  headers: IncomingHttpHeaders,
  port: number,
  request: IncomingMessage,
) => Promise<Response>;

export function registerLocalApi(
  server: ViteDevServer | PreviewServer,
  path: string,
  handler: Handler,
) {
  server.middlewares.use((request, response, next) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (!url.pathname.startsWith(`${path}/`)) return next();
    const address = server.httpServer?.address();
    if (!address || typeof address === "string") return next();

    void handler(request.method, url, request.headers, address.port, request)
      .then(async (result) => {
        const body = Buffer.from(await result.arrayBuffer());
        result.headers.forEach((value, key) => {
          if (key !== "set-cookie") response.setHeader(key, value);
        });
        const cookies = result.headers.getSetCookie();
        if (cookies.length) response.setHeader("Set-Cookie", cookies);
        response.writeHead(result.status);
        response.end(body);
      })
      .catch(next);
  });
}
