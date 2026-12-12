import { createServer } from "vite-plus";
import { expect, test } from "vite-plus/test";
import { chatgptLocalApi } from "./plugin";

test("プロキシ経由のリクエストはOAuthの戻り先を含めて拒否する", async ({ onTestFinished }) => {
  const server = await createServer({
    configFile: false,
    envFile: false,
    server: { host: "127.0.0.1", port: 0, ws: false },
    plugins: [chatgptLocalApi()],
  });
  onTestFinished(() => server.close());
  await server.listen();
  const address = server.httpServer?.address();
  if (!address || typeof address === "string") throw new Error();
  const origin = `http://127.0.0.1:${address.port}`;
  for (const path of ["/api/chatgpt/session", "/auth/callback"]) {
    const response = await fetch(origin + path, {
      headers: { "x-forwarded-proto": "https" },
      redirect: "manual",
    });
    expect(response.status).toBe(403);
  }
  const invalid = await fetch(origin + "/api/chatgpt/responses", {
    method: "POST",
    headers: { origin },
    body: "{",
  });
  expect(invalid.status).toBe(400);
});
