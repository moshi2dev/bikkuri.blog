import { Hono } from "hono";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { calculatePKCECodeChallenge } from "openid-client";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { auth } from "./auth";
import type { WebEnv } from "./env";

const origin = "https://blog.example.org";
const issuer = "https://sso.example.org/realms/club";
const env = {
  APP_ORIGIN: origin,
  KEYCLOAK_ISSUER: issuer,
  KEYCLOAK_CLIENT_ID: "blog",
  KEYCLOAK_CLIENT_SECRET: "client-secret",
  SESSION_SECRET: "a".repeat(32),
};
const app = new Hono<WebEnv>()
  .route("/", auth)
  .get("/api/identity", (c) => c.json(c.get("user")))
  .get("*", (c) => c.text("SPA"));
const article = "/articles/123?relay=wss%3A%2F%2Frelay.example.org%2F";

function request(path: string, cookie = "", method = "GET") {
  return app.request(origin + path, { method, headers: { cookie } }, env);
}

function cookieFrom(response: Response, name: string) {
  return response.headers
    .getSetCookie()
    .find((line) => line.startsWith(name + "="))!
    .split("; ");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// 通信先だけを差し替え、OIDC の検証と Cookie の署名は実際の処理を通す。
async function login(returnTo: string) {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  let nonce: string | null = null;
  const tokenRequest = vi.fn(async (body: URLSearchParams) => {
    const id_token = await new SignJWT({ nonce, email: "member@example.org" })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuer(issuer)
      .setAudience(body.get("client_id")!)
      .setSubject("member")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
    return Response.json({ access_token: "private", token_type: "Bearer", id_token });
  });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    switch (String(url)) {
      case issuer + "/.well-known/openid-configuration":
        return Response.json({
          issuer,
          authorization_endpoint: issuer + "/auth",
          token_endpoint: issuer + "/token",
          jwks_uri: issuer + "/certs",
        });
      case issuer + "/token":
        return tokenRequest(init.body as URLSearchParams);
      case issuer + "/certs":
        return Response.json({ keys: [await exportJWK(publicKey)] });
      default:
        throw new Error("unexpected request");
    }
  });
  const start = await request("/auth/login?" + new URLSearchParams({ returnTo }));
  const params = new URL(start.headers.get("location")!).searchParams;
  nonce = params.get("nonce");
  const [cookie] = cookieFrom(start, "__Host-login");
  const callback = (state = params.get("state")) =>
    app.request(
      `http://127.0.0.1:8788/auth/callback?code=code&state=${state}`,
      { headers: { cookie } },
      env,
    );
  return { params, callback, tokenRequest, cookie };
}

test("ログインとダウンロードは公開し、API と記事は引き続き認証を求める", async () => {
  expect(await (await request("/login")).text()).toBe("SPA");
  expect((await request("/download")).status).toBe(200);
  expect((await request("/download", "", "POST")).status).toBe(401);
  expect(await (await request("/assets/app.js")).text()).toBe("SPA");
  expect((await request("/api/identity")).status).toBe(401);
  expect((await request("/api/session", "__Host-session=invalid")).status).toBe(401);
  expect((await request(article)).headers.get("location")).toBe(
    "/login?" + new URLSearchParams({ returnTo: article }),
  );
});

test("署名用の秘密が未設定か短すぎる場合はログインを開始しない", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  for (const SESSION_SECRET of [undefined, "short"]) {
    const response = await app.request("/auth/login", {}, { ...env, SESSION_SECRET });
    expect(response.headers.get("location")).toBe("/login?error=auth");
    expect(response.headers.has("set-cookie")).toBe(false);
  }
  expect(fetch).not.toHaveBeenCalled();
});

test("PKCE と ID トークンで認証し、記事へ戻る。期限を過ぎた Cookie は拒否する", async () => {
  const { params, callback, tokenRequest } = await login(article);
  expect(params.get("redirect_uri")).toBe(origin + "/auth/callback");
  expect(params.get("code_challenge_method")).toBe("S256");
  expect(params.get("nonce")).toBeTruthy();
  const result = await callback();
  expect(result.headers.get("location")).toBe(article);
  const body = tokenRequest.mock.calls[0][0];
  expect(body.get("redirect_uri")).toBe(params.get("redirect_uri"));
  expect(await calculatePKCECodeChallenge(body.get("code_verifier")!)).toBe(
    params.get("code_challenge"),
  );
  const [cookie, ...attributes] = cookieFrom(result, "__Host-session");
  expect(cookie).not.toContain("private");
  expect(attributes).toEqual(
    expect.arrayContaining(["Secure", "HttpOnly", "SameSite=Lax", "Path=/"]),
  );
  expect(await (await request("/api/identity", cookie)).json()).toEqual({
    sub: "member",
    email: "member@example.org",
  });
  const session = await request("/api/session", cookie);
  expect(await session.json()).toEqual({
    connected: true,
    email: "member@example.org",
    canRunPrompts: true,
  });
  vi.useFakeTimers();
  vi.advanceTimersByTime(3_601_000);
  expect((await request("/api/session", cookie)).status).toBe(401);
});

test("ログイン試行をセッションに転用できず、state の不一致や外部への遷移を拒否する", async () => {
  const { callback, tokenRequest, cookie } = await login("//example.com");
  const forged = cookie.replace("__Host-login", "__Host-session");
  expect((await request("/api/session", forged)).status).toBe(401);
  expect((await callback("wrong")).headers.get("location")).toBe("/login?error=auth");
  expect(tokenRequest).not.toHaveBeenCalled();
  expect((await callback()).headers.get("location")).toBe("/");
});

test("ログアウト時はアプリと osu! の両方の Cookie を破棄する", async () => {
  const result = await request("/auth/logout", "", "POST");
  const cookies = result.headers.getSetCookie();
  for (const name of ["__Host-session", "__Host-login", "__Host-osu", "__Host-osu-login"])
    expect(cookies.some((line) => line.startsWith(name + "=") && line.includes("Max-Age=0"))).toBe(
      true,
    );
});
