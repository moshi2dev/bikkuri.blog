import { readTailnetOrigin } from "../auth/tailnet";
import { isOsuProfile, type OsuProfile } from "../../shared/auth/osu-profile";
import { pkceChallenge } from "../auth/security";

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
    (!(loopback && redirectUri.protocol === "http:") && !readTailnetOrigin(redirectUri.origin))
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
    code_challenge: pkceChallenge(verifier),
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
  const token = await fetchOsuToken(
    config,
    {
      grant_type: "authorization_code",
      redirect_uri: config.redirectUri.href,
      code,
      code_verifier: verifier,
    },
    request,
  );
  const response = await request("https://osu.ppy.sh/api/v2/me", {
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("osu! profile request failed");
  const profile: unknown = await response.json();
  if (!isOsuProfile(profile)) throw new Error("Invalid osu! profile");
  return { id: profile.id, username: profile.username };
}

export async function fetchOsuToken(
  config: OsuConfig,
  fields: Record<string, string>,
  request = fetch,
) {
  const response = await request("https://osu.ppy.sh/oauth/token", {
    method: "POST",
    headers: { Accept: "application/json" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      ...fields,
    }),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("osu! token exchange failed");
  const data: unknown = await response.json();
  if (
    typeof data !== "object" ||
    data === null ||
    !("access_token" in data) ||
    typeof data.access_token !== "string" ||
    !data.access_token
  ) {
    throw new Error("Invalid osu! token");
  }

  return data.access_token;
}
