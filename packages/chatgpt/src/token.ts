import { createRemoteJWKSet, jwtVerify } from "jose";

export const issuer = "https://auth.openai.com";
export const resource = "https://api.openai.com/v1";
export const scopes =
  "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
const tokenEndpoint = `${issuer}/api/accounts/oauth/token`;
const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));

export async function exchangeToken(body: URLSearchParams) {
  const response = await fetch(tokenEndpoint, {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok || typeof data !== "object" || data === null) {
    throw new Error(`OpenAI token exchange failed (${response.status}).`);
  }
  return data as Record<string, unknown>;
}

export async function verifyIdentityToken(idToken: string, clientId: string, nonce: string) {
  const { payload } = await jwtVerify(idToken, jwks, {
    issuer,
    audience: clientId,
    requiredClaims: ["sub", "exp", "iat"],
    clockTolerance: 5,
  });
  if (payload.nonce !== nonce || typeof payload.sub !== "string") {
    throw new Error("OpenAI identity validation failed.");
  }
  return { sub: payload.sub, email: payload.email };
}
