import { Hono } from "hono";
import { calculatePKCECodeChallenge } from "openid-client";
import { afterEach, expect, test, vi } from "vite-plus/test";
import auth from "../../auth/src/index";
import { complete } from "./aiSakura";
import type { WebEnv } from "./env";
import { osu } from "./osu";

vi.mock("./aiSakura", () => ({ complete: vi.fn() }));

const credentials = { OSU_CLIENT_ID: "123", OSU_CLIENT_SECRET: "auth-only" };
const binding = {
  props: { client: "web" },
  waitUntil: vi.fn(),
  passThroughOnException: vi.fn(),
};
const env = {
  APP_ORIGIN: "https://blog.example.org",
  SESSION_SECRET: "test-secret".repeat(4),
  OSU_AUTH: {
    fetch: vi.fn(async (req: Request) => auth.fetch(req, credentials, binding)),
  },
};
const app = new Hono<WebEnv>()
  .use("*", async (c, next) => {
    c.set("user", { sub: c.req.header("user") ?? "member", email: null });
    await next();
  })
  .route("/", osu);
const callback = "/auth/osu/callback";
const profile = { id: 11, username: "user" };
const token = "private-access-token";

function request(path: string, cookie = "", body?: unknown, user?: string) {
  return app.request(
    path,
    {
      method: body ? "POST" : "GET",
      headers: { cookie, ...(user && { user }) },
      body: JSON.stringify(body),
    },
    env,
  );
}

async function connect() {
  const upstream = vi
    .fn<(url: string, init: RequestInit) => Response>()
    .mockReturnValueOnce(
      Response.json({ access_token: token, refresh_token: "refresh", expires_in: 100 }),
    )
    .mockReturnValueOnce(Response.json({ ...profile, extra: "private" }));
  vi.stubGlobal("fetch", upstream);
  const start = await request("/api/osu/login", "", {});
  const { url } = (await start.json()) as { url: string };
  const params = new URL(url).searchParams;
  const login = start.headers.get("Set-Cookie")!.split(";")[0];
  const finish = (state = params.get("state"), user?: string) =>
    request(`${callback}?code=abc&state=${state}`, login, undefined, user);
  return { finish, params, upstream };
}

function sessionCookie(response: Response) {
  return response.headers
    .getSetCookie()
    .find((value) => value.startsWith("__Host-osu="))!
    .split(";")[0];
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  vi.useRealTimers();
});

test("osu! の認可開始と完了で同じ部員、state、PKCE を照合する", async () => {
  const { params, finish, upstream } = await connect();
  expect(params.get("client_id")).toBe(credentials.OSU_CLIENT_ID);
  expect(params.get("redirect_uri")).toBe(env.APP_ORIGIN + callback);
  expect(params.get("scope")).toBe("identify public");
  expect((await finish("wrong")).headers.get("location")).toBe("/settings?osu=failed");
  await finish(undefined, "other");
  expect(env.OSU_AUTH.fetch).toHaveBeenCalledOnce();
  expect(upstream).not.toHaveBeenCalled();
  const result = await finish();
  expect(result.headers.get("location")).toBe("/settings");
  expect(env.OSU_AUTH.fetch).toHaveBeenCalledTimes(2);
  for (const [req] of env.OSU_AUTH.fetch.mock.calls) {
    expect(req.redirect).toBe("manual");
    expect(req.headers.has("cookie")).toBe(false);
  }
  expect(upstream.mock.calls[0][0]).toBe("https://osu.ppy.sh/oauth/token");
  const init = upstream.mock.calls[0][1];
  expect(init.redirect).toBe("manual");
  const body = init.body as URLSearchParams;
  expect(body.get("client_secret")).toBe(credentials.OSU_CLIENT_SECRET);
  expect(body.get("redirect_uri")).toBe(params.get("redirect_uri"));
  expect(await calculatePKCECodeChallenge(body.get("code_verifier")!)).toBe(
    params.get("code_challenge"),
  );
  const cookie = sessionCookie(result);
  expect(cookie).not.toContain(token);
  const path = "/api/osu/session";
  expect(await (await request(path, cookie)).json()).toEqual({ profile });
  expect(await (await request(path, cookie + "abc")).json()).toEqual({ profile: null });
  expect(await (await request(path, cookie, undefined, "other")).json()).toEqual({ profile: null });
  const logout = await request("/api/osu/logout", cookie, {});
  expect(sessionCookie(logout)).toBe("__Host-osu=");
  vi.useFakeTimers();
  vi.advanceTimersByTime(101_000);
  expect(await (await request(path, cookie)).json()).toEqual({ profile: null });
});

test.each([
  { reason: "認証情報がない", secrets: {}, props: binding.props },
  { reason: "Desktop に戻る", secrets: credentials, props: {} },
])("認証 Worker が $reason 場合は Web の認可を開始しない", async ({ secrets, props }) => {
  env.OSU_AUTH.fetch.mockImplementationOnce(async (req) =>
    auth.fetch(req, secrets, { ...binding, props }),
  );
  const start = await request("/api/osu/login", "", {});
  expect(start.status).toBe(503);
  expect(start.headers.get("set-cookie")).toBeNull();
});

test("検索結果と照合した曲だけを AI の指定順で返す", async () => {
  const { finish, upstream } = await connect();
  const cookie = sessionCookie(await finish());
  const path = "/api/osu/playlist";
  const post = { article: "test", model: "model" };
  expect((await request(path, "", post)).status).toBe(403);
  expect((await request(path, cookie, { ...post, article: " " })).status).toBe(400);
  expect((await request(path, cookie, { ...post, article: "a".repeat(132_000) })).status).toBe(413);
  expect(complete).not.toHaveBeenCalled();
  const song = { title: "Spring", artist: "artist", genre_id: 10 };
  for (const ids of [
    [1, 3],
    [2, 2],
    [2, 1],
  ]) {
    vi.mocked(complete)
      .mockResolvedValueOnce('[{"kind":"genre","genre":10}]')
      .mockResolvedValueOnce(
        JSON.stringify(ids.map((id) => ({ id, evidence: "test", reason: "reason" }))),
      );
    upstream.mockReturnValueOnce(
      Response.json({
        beatmapsets: [
          { ...song, id: 1, title_unicode: "春" },
          { ...song, id: 2, covers: { cover: "https://evil.example/" } },
          { ...song, id: 3, genre_id: 12 },
        ],
      }),
    );
    const response = await request(path, cookie, post);
    if (ids[0] !== 2 || ids[1] !== 1) expect(response.status).toBe(502);
    else
      expect(await response.json()).toEqual([
        { id: 2, title: "Spring", artist: "artist" },
        { id: 1, title: "春", artist: "artist" },
      ]);
  }
  const [url, options] = upstream.mock.calls[2];
  expect(new URL(url).searchParams.get("g")).toBe("10");
  expect(options.headers).toMatchObject({ Authorization: "Bearer " + token });
});

test("AI が別表記の作品と記事本文のつながりを判断して選ぶ", async () => {
  const { finish, upstream } = await connect();
  const cookie = sessionCookie(await finish());
  const article = "本人は蓮ノ空女学院スクールアイドルクラブの楽曲を聴く。";
  const evidence = "蓮ノ空女学院スクールアイドルクラブの楽曲を聴く";
  vi.mocked(complete)
    .mockResolvedValueOnce(
      JSON.stringify([
        { kind: "genre", genre: 10 },
        {
          kind: "term",
          query: "Hasunosora",
          evidence,
        },
        { kind: "term", query: "Highscore", evidence: "Highscore が好き" },
      ]),
    )
    .mockResolvedValueOnce(JSON.stringify([{ id: 2, evidence, reason: "蓮ノ空の楽曲である" }]));
  upstream.mockReturnValueOnce(
    Response.json({
      beatmapsets: [
        { id: 1, title: "Highscore", artist: "Panda Eyes & Teminite" },
        {
          id: 2,
          title: "Dream Believers",
          artist: "蓮ノ空女学院スクールアイドルクラブ",
          source: "ラブライブ！蓮ノ空女学院スクールアイドルクラブ",
        },
      ],
    }),
  );
  const response = await request("/api/osu/playlist", cookie, { article, model: "model" });
  expect(await response.json()).toEqual([
    { id: 2, title: "Dream Believers", artist: "蓮ノ空女学院スクールアイドルクラブ" },
  ]);
  expect(upstream).toHaveBeenCalledTimes(3);
  const [url] = upstream.mock.calls[2];
  expect(new URL(url).searchParams.get("q")).toBe("Hasunosora");
  expect(complete).toHaveBeenLastCalledWith(
    expect.anything(),
    "model",
    expect.stringContaining("Highscore"),
  );
});
