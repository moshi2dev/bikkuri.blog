import { createHash } from "node:crypto";
import { isOsuProfile, type OsuProfile } from "../../src/auth/osu-profile";

export const authPath = "/api/auth/osu";

export interface OsuConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: URL;
}

export function readOsuConfig(env: Record<string, string>): OsuConfig | undefined {
  const { OSU_CLIENT_ID: clientId, OSU_CLIENT_SECRET: clientSecret, OSU_REDIRECT_URI: uri } = env;
  if (!clientId || !/^\d+$/.test(clientId) || !clientSecret || !uri || !URL.canParse(uri)) return;
  const redirectUri = new URL(uri);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(redirectUri.hostname);
  if (
    redirectUri.pathname !== `${authPath}/callback` ||
    redirectUri.search ||
    redirectUri.hash ||
    redirectUri.username ||
    redirectUri.password ||
    (redirectUri.protocol !== "https:" && !(loopback && redirectUri.protocol === "http:"))
  ) {
    return;
  }
  return { clientId, clientSecret, redirectUri };
}

export function authorizationUrl(config: OsuConfig, state: string, verifier: string) {
  const url = new URL("https://osu.ppy.sh/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri.href,
    response_type: "code",
    scope: "identify",
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString();
  return url.href;
}

export async function getOsuProfile(
  config: OsuConfig,
  code: string,
  verifier: string,
  request: typeof fetch,
): Promise<OsuProfile> {
  const token = await request("https://osu.ppy.sh/oauth/token", {
    method: "POST",
    headers: { Accept: "application/json" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: "authorization_code",
      redirect_uri: config.redirectUri.href,
      code,
      code_verifier: verifier,
    }),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!token.ok) throw new Error("osu! token exchange failed");
  const data: unknown = await token.json();
  if (
    typeof data !== "object" ||
    data === null ||
    !("access_token" in data) ||
    typeof data.access_token !== "string" ||
    !data.access_token
  ) {
    throw new Error("Invalid osu! token");
  }

  const response = await request("https://osu.ppy.sh/api/v2/me", {
    headers: { Accept: "application/json", Authorization: `Bearer ${data.access_token}` },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("osu! profile request failed");
  const profile: unknown = await response.json();
  if (!isOsuProfile(profile)) throw new Error("Invalid osu! profile");
  return { id: profile.id, username: profile.username };
}
