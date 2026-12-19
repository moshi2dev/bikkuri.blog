import { expect, test, vi } from "vite-plus/test";
import app from "./index";

const origin = "https://blog.example.org";
const env = { APP_ORIGIN: origin, ASSETS: { fetch: vi.fn(() => new Response("SPA")) } };

test("未認証の API とコールバックを SPA に渡さない", async () => {
  const api = await app.request("/api/models", {}, env);
  expect(api.status).toBe(401);
  expect(api.headers.get("cache-control")).toBe("no-store");
  expect((await app.request("/api/osu/session", {}, env)).status).toBe(401);
  const osu = await app.request("/auth/osu/callback?code=invalid", {}, env);
  expect(osu.headers.get("location")).toBe("/login?error=auth");
  const callback = await app.request("/auth/callback?code=invalid", {}, env);
  expect(callback.headers.get("location")).toBe("/login?error=auth");
  expect(env.ASSETS.fetch).not.toHaveBeenCalled();
});

test("静的ファイルから返すログイン画面にも配信時の制限を適用する", async () => {
  const response = await app.request("/login", {}, env);
  expect(await response.text()).toBe("SPA");
  expect(response.headers.get("X-Frame-Options")).toBe("DENY");
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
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
