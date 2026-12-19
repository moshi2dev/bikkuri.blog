import { expect, test, vi } from "vite-plus/test";
import app from "./index";

const origin = "https://blog.example.org";
const env = { APP_ORIGIN: origin, ASSETS: { fetch: vi.fn(() => new Response("SPA")) } };

test("未認証の API とコールバックを SPA に渡さない", async () => {
  const api = await app.request("/api/models", {}, env);
  expect(api.status).toBe(401);
  expect(api.headers.get("cache-control")).toBe("no-store");
  const callback = await app.request("/auth/callback?code=invalid", {}, env);
  expect(callback.headers.get("location")).toBe("/login?error=auth");
  expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  expect(await (await app.request("/login", {}, env)).text()).toBe("SPA");
});

test("POST は自サイトからの JSON だけを受け付ける", async () => {
  const post = (from: string, type = "application/json") =>
    app.request(
      "/auth/logout",
      { method: "POST", headers: { Origin: from, "Content-Type": type } },
      env,
    );
  expect((await post("https://other.example.org")).status).toBe(403);
  expect((await post(origin, "text/plain")).status).toBe(415);
  expect((await post(origin)).status).toBe(200);
});
