import { Hono, type Context } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import * as oidc from "openid-client";
import type { WebEnv } from "./env";

type Cookies = {
  "__Host-login": {
    expectedState: string;
    expectedNonce: string;
    pkceCodeVerifier: string;
    returnTo: string;
  };
  "__Host-session": WebEnv["Variables"]["user"];
};
const options = { secure: true, httpOnly: true, sameSite: "Lax", path: "/" } as const;
const callback = "/auth/callback";

function configured(env: WebEnv["Bindings"]) {
  return (
    env.SESSION_SECRET?.trim().length >= 32 &&
    !!env.APP_ORIGIN &&
    !!env.KEYCLOAK_ISSUER &&
    !!env.KEYCLOAK_CLIENT_ID &&
    !!env.KEYCLOAK_CLIENT_SECRET
  );
}

async function save<K extends keyof Cookies>(
  c: Context<WebEnv>,
  name: K,
  data: Cookies[K],
  maxAge: number,
) {
  const value = JSON.stringify({ data, expires: Date.now() + maxAge * 1000 });
  await setSignedCookie(c, name, value, c.env.SESSION_SECRET, { ...options, maxAge });
}

async function read<K extends keyof Cookies>(c: Context<WebEnv>, name: K) {
  if (!configured(c.env)) return;
  const value = await getSignedCookie(c, c.env.SESSION_SECRET, name);
  if (!value) return;
  // ブラウザの Max-Age に加えて、署名した期限を Worker でも確認する。
  const { data, expires } = JSON.parse(value) as { data: Cookies[K]; expires: number };
  if (expires > Date.now()) return data;
}

function keycloak(env: WebEnv["Bindings"]) {
  return oidc.discovery(
    new URL(env.KEYCLOAK_ISSUER),
    env.KEYCLOAK_CLIENT_ID,
    env.KEYCLOAK_CLIENT_SECRET,
    undefined,
    { execute: [oidc.enableNonRepudiationChecks], timeout: 10 },
  );
}

function returnPath(origin: string, path?: string) {
  // 署名 Cookie に収まる、アプリ内の画面だけに戻す。
  if (!path?.startsWith("/")) return "/";
  const url = new URL(path, origin);
  if (url.origin !== origin || url.pathname.startsWith("//")) return "/";
  if (url.pathname.startsWith("/auth/") || url.pathname.startsWith("/api/")) return "/";
  const target = url.pathname + url.search + url.hash;
  return encodeURIComponent(target).length <= 3000 ? target : "/";
}

export const auth = new Hono<WebEnv>();

auth.get("/auth/login", async (c) => {
  if (!configured(c.env)) return c.redirect("/login?error=auth");
  try {
    const config = await keycloak(c.env);
    const attempt = {
      expectedState: oidc.randomState(),
      expectedNonce: oidc.randomNonce(),
      pkceCodeVerifier: oidc.randomPKCECodeVerifier(),
      returnTo: returnPath(c.env.APP_ORIGIN, c.req.query("returnTo")),
    };
    const url = oidc.buildAuthorizationUrl(config, {
      redirect_uri: new URL(callback, c.env.APP_ORIGIN).href,
      scope: "openid email",
      state: attempt.expectedState,
      nonce: attempt.expectedNonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(attempt.pkceCodeVerifier),
      code_challenge_method: "S256",
    });
    await save(c, "__Host-login", attempt, 600);
    return c.redirect(url);
  } catch {
    return c.redirect("/login?error=auth");
  }
});

auth.get(callback, async (c) => {
  const attempt = await read(c, "__Host-login");
  deleteCookie(c, "__Host-login", options);
  if (!attempt) return c.redirect("/login?error=auth");
  try {
    // 開発用プロキシ経由でも認可開始時の redirect_uri を使う。
    const url = new URL(callback + new URL(c.req.url).search, c.env.APP_ORIGIN);
    const result = await oidc.authorizationCodeGrant(await keycloak(c.env), url, attempt);
    const claims = result.claims();
    if (!claims?.sub) return c.redirect("/login?error=auth");
    const email = typeof claims.email === "string" ? claims.email : null;
    await save(c, "__Host-session", { sub: claims.sub, email }, 3600);
    return c.redirect(attempt.returnTo);
  } catch {
    return c.redirect("/login?error=auth");
  }
});

auth.post("/auth/logout", (c) => {
  for (const name of ["__Host-login", "__Host-session", "__Host-osu", "__Host-osu-login"])
    deleteCookie(c, name, options);
  return c.json({ connected: false });
});

auth.use("*", async (c, next) => {
  const path = c.req.path;
  if (
    path === "/login" ||
    (path === "/download" && c.req.method === "GET") ||
    path.startsWith("/assets/")
  )
    return next();
  const user = await read(c, "__Host-session");
  if (!user) {
    if (path.startsWith("/api/") || c.req.method !== "GET")
      return c.json({ error: "unauthorized" }, 401);
    if (path.startsWith("/auth/")) return c.redirect("/login?error=auth");
    const url = new URL(c.req.url);
    return c.redirect(`/login?${new URLSearchParams({ returnTo: url.pathname + url.search })}`);
  }
  c.set("user", user);
  await next();
});

auth.get("/api/session", (c) =>
  c.json({ connected: true, email: c.get("user").email, canRunPrompts: true }),
);
