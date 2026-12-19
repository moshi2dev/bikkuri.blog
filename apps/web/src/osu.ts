import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { EncryptJWT, jwtDecrypt } from "jose";
import { calculatePKCECodeChallenge, randomPKCECodeVerifier, randomState } from "openid-client";
import * as v from "valibot";
import type { WebEnv } from "./env";
import { selectPlaylist } from "./osuPlaylist";

export const osu = new Hono<WebEnv>();
type Ctx = Context<WebEnv>;
const login = "__Host-osu-login";
const session = "__Host-osu";
const cookie = { httpOnly: true, secure: true, path: "/", sameSite: "Lax" } as const;
const callback = "/auth/osu/callback";
const profile = v.object({
  id: v.pipe(v.number(), v.safeInteger(), v.minValue(1)),
  username: v.pipe(v.string(), v.trim(), v.nonEmpty()),
});
type Cookies = {
  [login]: { state: string; verifier: string };
  [session]: { token: string; profile: v.InferOutput<typeof profile> };
};

function key(c: Ctx) {
  const secret = new TextEncoder().encode("osu:" + c.env.SESSION_SECRET);
  return crypto.subtle.digest("SHA-256", secret).then((hash) => new Uint8Array(hash));
}

// 連携途中の情報とトークンは用途・部員ごとに分離し、ブラウザには暗号文だけを渡す。
async function save<K extends keyof Cookies>(c: Ctx, name: K, data: Cookies[K], maxAge: number) {
  const value = await new EncryptJWT({ data })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setAudience(name)
    .setSubject(c.get("user").sub)
    .setExpirationTime(Math.floor(Date.now() / 1000) + maxAge)
    .encrypt(await key(c));
  setCookie(c, name, value, { ...cookie, maxAge });
}

async function read<K extends keyof Cookies>(c: Ctx, name: K) {
  const value = getCookie(c, name);
  if (!value) return;
  const result = await jwtDecrypt<{ data: Cookies[K] }>(value, await key(c), {
    audience: name,
    subject: c.get("user").sub,
    keyManagementAlgorithms: ["dir"],
    contentEncryptionAlgorithms: ["A256GCM"],
  }).catch(() => null);
  return result?.payload.data;
}

function authRequest(c: Ctx, path: string, init?: RequestInit) {
  // ブラウザのヘッダーや Cookie を転送せず、認可先へのリダイレクトはブラウザに任せる。
  const request = new Request(c.env.APP_ORIGIN + path, { ...init, redirect: "manual" });
  return c.env.OSU_AUTH.fetch(request);
}

osu.post("/api/osu/login", async (c) => {
  const state = randomState();
  const verifier = randomPKCECodeVerifier();
  const query = new URLSearchParams({
    state,
    code_challenge: await calculatePKCECodeChallenge(verifier),
  });
  const response = await authRequest(c, "/osu/authorize?" + query);
  const url = response.headers.get("Location");
  if (
    response.status !== 302 ||
    !url?.startsWith("https://osu.ppy.sh/oauth/authorize?") ||
    new URL(url).searchParams.get("redirect_uri") !== c.env.APP_ORIGIN + callback
  )
    return c.body(null, 503);
  await save(c, login, { state, verifier }, 600);
  return c.json({ url });
});

async function request(path: string, init: RequestInit) {
  const res = await fetch("https://osu.ppy.sh" + path, {
    ...init,
    redirect: "manual",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error("OSU_REQUEST_FAILED");
  return res.json();
}

osu.get(callback, async (c) => {
  const pending = await read(c, login);
  deleteCookie(c, login, cookie);
  const { code, state } = c.req.query();
  if (!pending || pending.state !== state || !code) return c.redirect("/settings?osu=failed");
  try {
    const response = await authRequest(c, "/osu/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, code_verifier: pending.verifier }),
    });
    if (!response.ok) throw new Error("OSU_REQUEST_FAILED");
    const { access_token: token, expires_in } = v.parse(
      v.object({
        access_token: v.pipe(v.string(), v.nonEmpty()),
        expires_in: v.pipe(v.number(), v.integer(), v.minValue(1)),
      }),
      await response.json(),
    );
    const user = await request("/api/v2/me", {
      headers: { Accept: "application/json", Authorization: "Bearer " + token },
    });
    await save(c, session, { token, profile: v.parse(profile, user) }, expires_in);
    return c.redirect("/settings");
  } catch {
    return c.redirect("/settings?osu=failed");
  }
});

osu.get("/api/osu/session", async (c) => {
  const current = await read(c, session);
  return c.json({ profile: current?.profile ?? null });
});

osu.post("/api/osu/logout", (c) => {
  deleteCookie(c, session, cookie);
  deleteCookie(c, login, cookie);
  return c.body(null, 204);
});

const input = v.object({
  model: v.pipe(v.string(), v.nonEmpty(), v.maxLength(200)),
  article: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty(),
    v.check((text) => Array.from(text).length <= 20_000),
  ),
});

const limit = bodyLimit({ maxSize: 128 * 1024, onError: (c) => c.body(null, 413) });
osu.post("/api/osu/playlist", limit, async (c) => {
  const current = await read(c, session);
  if (!current) return c.body(null, 403);
  const body = v.safeParse(input, await c.req.json().catch(() => null));
  if (!body.success) return c.body(null, 400);
  try {
    const tracks = await selectPlaylist(c.env, body.output, async (query) =>
      request("/api/v2/beatmapsets/search?" + query, {
        headers: { Accept: "application/json", Authorization: "Bearer " + current.token },
      }),
    );
    return c.json(tracks);
  } catch {
    return c.body(null, 502);
  }
});
