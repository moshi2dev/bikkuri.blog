import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vite-plus/test";
import { ChatGptPromptAccessError } from "@bikkuri/chatgpt/credentials";
import { authPath, readOsuConfig } from "./oauth";
import { createOsuRoutes } from "./routes";

const origin = "http://localhost:5174";
const headers = { host: "localhost:5174", origin };
const config = {
  clientId: "42",
  clientSecret: "example-secret",
  redirectUri: new URL(`${authPath}/callback`, origin),
};
const url = (path: string) => new URL(`${authPath}${path}`, origin);
const signedInToChatGpt = async () => ({ subject: "test-account" });

async function signIn(route: ReturnType<typeof createOsuRoutes>) {
  const start = await route("POST", url("/sign-in"), headers);
  const { authorizationUrl } = await start.json();
  const authorization = new URL(authorizationUrl);
  const state = authorization.searchParams.get("state");
  const cookie = start.headers.getSetCookie()[0].split(";")[0];
  return { authorization, cookie, callback: url(`/callback?code=example&state=${state}`) };
}

test("uses PKCE to create a session that survives a route restart and can be revoked", async ({
  onTestFinished,
}) => {
  const directory = await mkdtemp(join(tmpdir(), "bikkuri-osu-"));
  onTestFinished(() => rm(directory, { recursive: true }));
  const path = join(directory, "sessions.sqlite");
  let verifier = "";
  const request = vi.fn<typeof fetch>(async (input, init) => {
    const upstream = new Request(input, init);
    if (new URL(upstream.url).pathname === "/oauth/token") {
      const body = new URLSearchParams(await upstream.text());
      expect(body.get("client_secret")).toBe(config.clientSecret);
      verifier = body.get("code_verifier") ?? "";
      return Response.json({ access_token: "example-token" });
    }
    expect(upstream.headers.get("authorization")).toBe("Bearer example-token");
    return Response.json({ id: 8, username: "Player" });
  });
  const route = createOsuRoutes(config, request, path, signedInToChatGpt);
  const { authorization, cookie, callback } = await signIn(route);

  const signedIn = await route("GET", callback, { ...headers, cookie });
  expect(signedIn.status).toBe(303);
  expect(authorization.searchParams.get("code_challenge")).toBe(
    createHash("sha256").update(verifier).digest("base64url"),
  );
  const session = signedIn.headers.getSetCookie()[1].split(";")[0];
  const sessionHeaders = { ...headers, cookie: session };

  const restarted = createOsuRoutes(config, request, path);
  expect(await (await restarted("GET", url("/session"), sessionHeaders)).json()).toEqual({
    available: true,
    profile: { id: 8, username: "Player" },
  });
  expect((await restarted("POST", url("/sign-out"), sessionHeaders)).status).toBe(200);
  expect(await (await route("GET", url("/session"), sessionHeaders)).json()).toEqual({
    available: true,
    profile: null,
  });
});

test("does not exchange a code from another browser or a reused state", async () => {
  const request = vi.fn<typeof fetch>(async () => new Response(null, { status: 400 }));
  const route = createOsuRoutes(config, request, undefined, signedInToChatGpt);
  const { callback, cookie } = await signIn(route);
  await route("GET", callback, headers);
  expect(request).not.toHaveBeenCalled();
  await route("GET", callback, { ...headers, cookie });
  await route("GET", callback, { ...headers, cookie });
  expect(request).toHaveBeenCalledTimes(1);
});

test("rejects sign-in from another origin before creating a state", async () => {
  const route = createOsuRoutes(config);
  const response = await route("POST", url("/sign-in"), {
    ...headers,
    origin: "http://localhost:5173",
  });
  expect(response.status).toBe(403);
  expect(response.headers.getSetCookie()).toEqual([]);
});

test("does not start osu! OAuth before ChatGPT is authorized", async () => {
  const route = createOsuRoutes(config, fetch, undefined, async () => {
    throw new ChatGptPromptAccessError();
  });
  const response = await route("POST", url("/sign-in"), headers);
  expect(response.status).toBe(401);
  expect(response.headers.getSetCookie()).toEqual([]);
});

test("外部のHTTPSサイトを認可の戻り先にしない", () => {
  const env = { OSU_CLIENT_ID: "42", OSU_CLIENT_SECRET: "secret" };
  const read = (host: string) =>
    readOsuConfig({ ...env, OSU_REDIRECT_URI: `https://${host}${authPath}/callback` });
  expect(read("blog.example.ts.net")).toBeDefined();
  expect(read("blog.example.org")).toBeUndefined();
});
