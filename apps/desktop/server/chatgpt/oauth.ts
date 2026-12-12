import { createHash, randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  readRegistration,
  writeCredential,
  writeRegistration,
  getHostId,
} from "@bikkuri/chatgpt/credentials";
import { redirectHome } from "./http.ts";
import {
  exchangeToken,
  issuer,
  resource,
  scopes,
  verifyIdentityToken,
} from "@bikkuri/chatgpt/token";

type PendingAuthorization = {
  clientId: string;
  nonce: string;
  verifier: string;
  redirectUri: string;
  createdAt: number;
  returnToDesktop: boolean;
};

const pendingAuthorizations = new Map<string, PendingAuthorization>();

export async function createAuthorizationUrl(port: number, returnToDesktop = false) {
  const state = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const redirectUri = `http://127.0.0.1:${port}/auth/callback`;
  const registration = await readRegistration();
  const clientId = registration?.clientId ?? "dynamic_agent_client";
  // state と PKCE verifier は callback までメモリに保持し、再起動後に再利用できないようにする
  pendingAuthorizations.set(state, {
    clientId,
    nonce,
    verifier,
    redirectUri,
    createdAt: Date.now(),
    returnToDesktop,
  });
  // 放置されたサインイン試行がメモリに残り続けないよう期限切れを掃除する
  for (const [key, value] of pendingAuthorizations) {
    if (Date.now() - value.createdAt > 10 * 60_000) pendingAuthorizations.delete(key);
  }

  const authorization = new URL(`${issuer}/api/accounts/authorize`);
  authorization.search = new URLSearchParams({
    client_id: clientId,
    ext_agent_host_id: await getHostId(),
    response_type: "code",
    redirect_uri: redirectUri,
    scope: scopes,
    resource,
    state,
    nonce,
    code_challenge_method: "S256",
    code_challenge: challenge,
  }).toString();
  if (clientId === "dynamic_agent_client") {
    authorization.searchParams.set("agent_name_hint", "bikkuri.blog");
  }
  return authorization.toString();
}

export async function handleCallback(
  request: IncomingMessage,
  response: ServerResponse,
  port: number,
) {
  if (request.headers.host !== `127.0.0.1:${port}`) {
    redirectHome(response, "invalid_callback");
    return;
  }
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
  const state = url.searchParams.get("state");
  const pending = state ? pendingAuthorizations.get(state) : undefined;
  if (!state || !pending || Date.now() - pending.createdAt > 10 * 60_000) {
    if (state) pendingAuthorizations.delete(state);
    redirectHome(response, "expired_sign_in");
    return;
  }
  // callback を処理する前に state を消費し、同じ認可コードの再送を拒否する
  pendingAuthorizations.delete(state);
  if (url.searchParams.get("error")) {
    redirectHome(response, "permission_not_granted", pending.returnToDesktop);
    return;
  }

  try {
    const code = url.searchParams.get("code");
    const callbackClientId = url.searchParams.get("client_id");
    const clientId = callbackClientId ?? pending.clientId;
    if (
      !code ||
      !clientId ||
      clientId === "dynamic_agent_client" ||
      (pending.clientId !== "dynamic_agent_client" &&
        callbackClientId !== null &&
        callbackClientId !== pending.clientId)
    ) {
      throw new Error("OpenAI did not return a registered client ID.");
    }

    const token = await exchangeToken(
      new URLSearchParams({
        grant_type: "authorization_code",
        client_id: clientId,
        code,
        code_verifier: pending.verifier,
        redirect_uri: pending.redirectUri,
        resource,
      }),
    );
    if (typeof token.id_token !== "string") throw new Error("OpenAI did not return an ID token.");
    const payload = await verifyIdentityToken(token.id_token, clientId, pending.nonce);
    const registration = await readRegistration();
    if (
      registration &&
      (registration.clientId !== clientId || registration.subject !== payload.sub)
    ) {
      throw new Error("The ChatGPT account does not match the saved registration.");
    }
    if (
      typeof token.access_token !== "string" ||
      typeof token.refresh_token !== "string" ||
      typeof token.expires_in !== "number"
    ) {
      throw new Error("OpenAI did not grant prompt execution credentials.");
    }
    const grantedScopes =
      typeof token.scope === "string" ? token.scope.split(" ").filter(Boolean) : [];
    await writeRegistration({ clientId, subject: payload.sub });
    await writeCredential({
      clientId,
      subject: payload.sub,
      email: typeof payload.email === "string" ? payload.email : null,
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      expiresAt: Date.now() + token.expires_in * 1000,
      scopes: grantedScopes,
    });
    redirectHome(
      response,
      grantedScopes.includes("chatgpt.tokens.use.direct") ? "connected" : "plan_usage_disabled",
      pending.returnToDesktop,
    );
  } catch {
    redirectHome(response, "sign_in_failed", pending.returnToDesktop);
  }
}
