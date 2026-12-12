import { createServer } from "vite-plus";
import { expect, test } from "vite-plus/test";
import { articleEvents } from "../soundtrack/article-events";
import { registerLocalApi } from "./local-api";

test("aborting a streaming fetch cancels the server-side work", async () => {
  const aborted = Promise.withResolvers<void>();
  const server = await createServer({
    configFile: false,
    server: { host: "127.0.0.1", port: 0, ws: false },
    plugins: [
      {
        name: "test-stream-abort",
        configureServer(vite) {
          registerLocalApi(
            vite,
            "/api/test",
            async (_method, _url, _headers, _port, _request, signal) =>
              articleEvents(async (send) => {
                send({ type: "title", title: "生成途中" });
                await new Promise<void>((resolve) => {
                  signal.addEventListener(
                    "abort",
                    () => {
                      aborted.resolve();
                      resolve();
                    },
                    { once: true },
                  );
                });
              }),
          );
        },
      },
    ],
  });
  try {
    await server.listen();
    const address = server.httpServer?.address();
    if (!address || typeof address === "string") throw new Error("No local test server");
    const controller = new AbortController();
    const response = await fetch(`http://127.0.0.1:${address.port}/api/test/stream`, {
      signal: controller.signal,
    });
    expect(response.status).toBe(200);
    const reader = response.body?.getReader();
    if (!reader || (await reader.read()).done) throw new Error("No streamed response");
    controller.abort();
    await aborted.promise;
    reader.releaseLock();
  } finally {
    await server.close();
  }
});
