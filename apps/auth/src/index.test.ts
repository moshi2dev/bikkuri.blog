import { afterEach, expect, test, vi } from "vite-plus/test";
import app from "./index";

const env = { OSU_CLIENT_ID: "123", OSU_CLIENT_SECRET: "test-secret" };
const ctx = { props: {}, waitUntil: vi.fn(), passThroughOnException: vi.fn() };
const redirect = "http://localhost:5180/auth/osu/callback";
const verifier = "a".repeat(43);
const tokens = { access_token: "access", refresh_token: "rotated", expires_in: 3600 };

afterEach(() => {
  vi.unstubAllGlobals();
});

function post(path: string, body: unknown) {
  return app.request(
    path,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    env,
    ctx,
  );
}

test("認可先と権限を固定し、state と PKCE を引き継ぐ", async () => {
  const state = "s".repeat(22);
  const response = await app.request(
    `/osu/authorize?state=${state}&code_challenge=${verifier}&client=web&redirect_uri=other`,
    { headers: { Origin: "https://blog.example.org" } },
    env,
    ctx,
  );
  const url = new URL(response.headers.get("location")!);
  expect(url.origin + url.pathname).toBe("https://osu.ppy.sh/oauth/authorize");
  expect(Object.fromEntries(url.searchParams)).toEqual({
    client_id: "123",
    redirect_uri: redirect,
    scope: "identify public",
    response_type: "code",
    state,
    code_challenge: verifier,
    code_challenge_method: "S256",
  });
});

test("コード交換と更新で必要な値だけを送受信する", async () => {
  const upstream = vi.fn((_url: string, _init: RequestInit) =>
    Response.json({ ...tokens, extra: "private" }),
  );
  vi.stubGlobal("fetch", upstream);
  const code = { code: "abc", code_verifier: verifier };
  for (const response of [
    await post("/osu/token", { ...code, grant_type: "client_credentials", redirect_uri: "other" }),
    await post("/osu/refresh", { refresh_token: "old" }),
  ]) {
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(tokens);
  }
  for (const [, init] of upstream.mock.calls) expect(init.redirect).toBe("manual");
  const client = { client_id: "123", client_secret: "test-secret" };
  expect(
    upstream.mock.calls.map(([, init]) => Object.fromEntries(init.body as URLSearchParams)),
  ).toEqual([
    { ...client, ...code, grant_type: "authorization_code", redirect_uri: redirect },
    { ...client, grant_type: "refresh_token", refresh_token: "old" },
  ]);
});

test("不正な入力を拒否し、上流のエラー詳細を返さない", async () => {
  const upstream = vi.fn(() =>
    Response.json({ error: "invalid_grant", detail: "private" }, { status: 400 }),
  );
  vi.stubGlobal("fetch", upstream);
  expect((await post("/osu/token", { code: "abc" })).status).toBe(400);
  expect((await post("/osu/refresh", {})).status).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
  const response = await post("/osu/refresh", { refresh_token: "expired" });
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({ error: "invalid_grant" });
});

test("トークン交換時に転送先を追跡せず、レスポンスを拒否する", async () => {
  const upstream = vi.fn(() => Response.redirect("https://example.org/", 307));
  vi.stubGlobal("fetch", upstream);
  const response = await post("/osu/token", { code: "abc", code_verifier: verifier });
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ error: "exchange_failed" });
  expect(upstream).toHaveBeenCalledOnce();
});
