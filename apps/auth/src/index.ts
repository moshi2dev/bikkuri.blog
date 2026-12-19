import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";

type Bindings = { OSU_CLIENT_ID: string; OSU_CLIENT_SECRET: string };
const app = new Hono<{ Bindings: Bindings }>();

function redirectUri(c: Context) {
  // Service Binding 経由の URL は Web Worker が APP_ORIGIN から組み立てる。
  // 公開 API ではクエリやヘッダーにかかわらず Desktop に戻す。
  return c.executionCtx.props?.client === "web"
    ? new URL("/auth/osu/callback", c.req.url).href
    : "http://localhost:5180/auth/osu/callback";
}

app.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  if (!/^\d+$/.test(c.env.OSU_CLIENT_ID) || !c.env.OSU_CLIENT_SECRET)
    return c.json({ error: "configuration_missing" }, 503);
  await next();
});

app.get("/osu/authorize", (c) => {
  const { state, code_challenge } = c.req.query();
  if (
    !state ||
    !/^[\w-]{20,128}$/.test(state) ||
    !code_challenge ||
    !/^[\w-]{43}$/.test(code_challenge)
  )
    return c.json({ error: "invalid_request" }, 400);
  const params = new URLSearchParams({
    client_id: c.env.OSU_CLIENT_ID,
    redirect_uri: redirectUri(c),
    response_type: "code",
    scope: "identify public",
    state,
    code_challenge,
    code_challenge_method: "S256",
  });
  return c.redirect(`https://osu.ppy.sh/oauth/authorize?${params}`);
});

app.post("/osu/:action{token|refresh}", bodyLimit({ maxSize: 16384 }), async (c) => {
  if (c.req.header("Content-Type")?.split(";")[0] !== "application/json")
    return c.json({ error: "invalid_request" }, 415);
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  const params: Record<string, string> = {
    client_id: c.env.OSU_CLIENT_ID,
    client_secret: c.env.OSU_CLIENT_SECRET,
  };
  if (c.req.param("action") === "token") {
    const { code, code_verifier } = body ?? {};
    if (
      typeof code !== "string" ||
      !code ||
      typeof code_verifier !== "string" ||
      !/^[\w.~-]{43,128}$/.test(code_verifier)
    )
      return c.json({ error: "invalid_request" }, 400);
    Object.assign(params, {
      grant_type: "authorization_code",
      code,
      code_verifier,
      redirect_uri: redirectUri(c),
    });
  } else {
    const refresh_token = body?.refresh_token;
    if (typeof refresh_token !== "string" || !refresh_token)
      return c.json({ error: "invalid_request" }, 400);
    Object.assign(params, { grant_type: "refresh_token", refresh_token });
  }
  try {
    const res = await fetch("https://osu.ppy.sh/oauth/token", {
      method: "POST",
      headers: { Accept: "application/json" },
      body: new URLSearchParams(params),
      // Workers で認証情報をリダイレクト先に転送しない。
      redirect: "manual",
      signal: AbortSignal.timeout(12000),
    });
    if (res.status >= 300 && res.status < 400) return c.json({ error: "exchange_failed" }, 502);
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      if (data.error === "invalid_grant") return c.json({ error: "invalid_grant" }, 401);
      return c.json({ error: "exchange_failed" }, 502);
    }
    const { access_token, refresh_token, expires_in } = data;
    if (
      typeof access_token === "string" &&
      access_token &&
      typeof refresh_token === "string" &&
      refresh_token &&
      typeof expires_in === "number" &&
      Number.isSafeInteger(expires_in) &&
      expires_in > 0
    )
      return c.json({ access_token, refresh_token, expires_in });
  } catch {
    // 上流のエラー本文や認証情報はクライアントに返さない。
  }
  return c.json({ error: "exchange_failed" }, 502);
});

export default app;
