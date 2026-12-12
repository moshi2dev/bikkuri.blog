import { createHash, randomBytes, randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { chmod, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { AsyncEntry } from "@napi-rs/keyring";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Plugin } from "vite";

const issuer = "https://auth.openai.com";
const tokenEndpoint = `${issuer}/api/accounts/oauth/token`;
const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
const scopes = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
const resource = "https://api.openai.com/v1";
const configDirectory = join(homedir(), ".config", "bikkuri.blog");
const registrationPath = join(configDirectory, "chatgpt-registration.json");
const hostIdPath = join(configDirectory, "host-id");
let credentialEntry: AsyncEntry | undefined;

function getCredentialEntry() {
  credentialEntry ??= new AsyncEntry("bikkuri.blog", "chatgpt", {
    linux: { store: "secret-service" },
  });
  return credentialEntry;
}

type Credential = {
  clientId: string;
  subject: string;
  email: string | null;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scopes: string[];
};

type Registration = {
  clientId: string;
  subject: string;
};

type PendingAuthorization = {
  clientId: string;
  nonce: string;
  verifier: string;
  redirectUri: string;
  createdAt: number;
};

const pendingAuthorizations = new Map<string, PendingAuthorization>();
let refreshInFlight: Promise<Credential> | undefined;

function respondJson(response: ServerResponse, status: number, data: unknown) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(data));
}

function respondError(response: ServerResponse, status: number, message: string) {
  respondJson(response, status, { error: message });
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 256_000) throw new Error("Request body is too large.");
    chunks.push(buffer);
  }
  const value: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Invalid request body.");
  }
  return value as Record<string, unknown>;
}

async function readCredential(): Promise<Credential | null> {
  const value = await getCredentialEntry().getPassword();
  return value ? (JSON.parse(value) as Credential) : null;
}

async function readRegistration(): Promise<Registration | null> {
  try {
    return JSON.parse(await readFile(registrationPath, "utf8")) as Registration;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function writeCredential(credential: Credential) {
  await getCredentialEntry().setPassword(JSON.stringify(credential));
}

async function deleteCredential() {
  await getCredentialEntry().deletePassword();
}

async function revokeCredential(credential: Credential): Promise<boolean> {
  try {
    const discoveryResponse = await fetch(`${issuer}/.well-known/openid-configuration`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!discoveryResponse.ok) return false;
    const discovery = (await discoveryResponse.json()) as { revocation_endpoint?: unknown };
    if (typeof discovery.revocation_endpoint !== "string") return false;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await fetch(discovery.revocation_endpoint, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            token: credential.refreshToken,
            token_type_hint: "refresh_token",
            client_id: credential.clientId,
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (response.ok) return true;
        if (response.status < 500) return false;
      } catch {
        if (attempt === 2) return false;
      }
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  } catch {
    return false;
  }
  return false;
}

async function writeRegistration(registration: Registration) {
  await mkdir(configDirectory, { recursive: true, mode: 0o700 });
  await chmod(configDirectory, 0o700);
  const temporaryPath = `${registrationPath}.${randomUUID()}.tmp`;
  await writeFile(temporaryPath, JSON.stringify(registration), { mode: 0o600, flag: "wx" });
  await rename(temporaryPath, registrationPath);
}

async function getHostId(): Promise<string> {
  try {
    return (await readFile(hostIdPath, "utf8")).trim();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  await mkdir(configDirectory, { recursive: true, mode: 0o700 });
  await chmod(configDirectory, 0o700);
  const hostId = `urn:uuid:${randomUUID()}`;
  try {
    await writeFile(hostIdPath, hostId, { mode: 0o600, flag: "wx" });
    return hostId;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    return (await readFile(hostIdPath, "utf8")).trim();
  }
}

function isAllowedOrigin(request: IncomingMessage, port: number) {
  const host = `127.0.0.1:${port}`;
  const origin = request.headers.origin;
  if (request.headers.host !== host) return false;
  if (origin === undefined) return request.method === "GET";
  return origin === `http://${host}`;
}

function redirectHome(response: ServerResponse, message?: string) {
  const target = new URL("/", "http://127.0.0.1");
  if (message) target.searchParams.set("chatgpt", message);
  response.writeHead(303, {
    location: `${target.pathname}${target.search}`,
    "cache-control": "no-store",
  });
  response.end();
}

async function exchangeToken(body: URLSearchParams) {
  const response = await fetch(tokenEndpoint, {
    method: "POST",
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

async function handleCallback(request: IncomingMessage, response: ServerResponse, port: number) {
  try {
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
    pendingAuthorizations.delete(state);
    if (url.searchParams.get("error")) {
      redirectHome(response, "permission_not_granted");
      return;
    }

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

    const { payload } = await jwtVerify(token.id_token, jwks, {
      issuer,
      audience: clientId,
      requiredClaims: ["sub", "exp", "iat"],
      clockTolerance: 5,
    });
    if (payload.nonce !== pending.nonce || typeof payload.sub !== "string") {
      throw new Error("OpenAI identity validation failed.");
    }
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
    );
  } catch {
    redirectHome(response, "sign_in_failed");
  }
}

async function getUsableCredential(): Promise<Credential> {
  const credential = await readCredential();
  if (!credential || !credential.scopes.includes("chatgpt.tokens.use.direct")) {
    throw new Error("ChatGPT plan usage is not enabled. Connect ChatGPT and grant plan usage.");
  }
  if (credential.expiresAt > Date.now() + 60_000) return credential;

  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const token = await exchangeToken(
        new URLSearchParams({
          grant_type: "refresh_token",
          client_id: credential.clientId,
          refresh_token: credential.refreshToken,
          resource,
        }),
      );
      if (
        typeof token.access_token !== "string" ||
        typeof token.refresh_token !== "string" ||
        typeof token.expires_in !== "number"
      ) {
        throw new Error("Could not refresh ChatGPT credentials. Reconnect your account.");
      }
      const refreshed: Credential = {
        ...credential,
        accessToken: token.access_token,
        refreshToken: token.refresh_token,
        expiresAt: Date.now() + token.expires_in * 1000,
        scopes:
          typeof token.scope === "string"
            ? token.scope.split(" ").filter(Boolean)
            : credential.scopes,
      };
      await writeCredential(refreshed);
      return refreshed;
    })();
  }
  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = undefined;
  }
}

async function listModels() {
  const credential = await getUsableCredential();
  const response = await fetch(`${resource}/models`, {
    headers: { authorization: `Bearer ${credential.accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await response.json().catch(() => null)) as { models?: unknown[] } | null;
  if (!response.ok || !Array.isArray(data?.models)) {
    throw new Error(`Could not load ChatGPT models (${response.status}).`);
  }
  return data.models.flatMap((item) => {
    if (typeof item !== "object" || item === null) return [];
    const model = item as { slug?: unknown; display_name?: unknown; visibility?: unknown };
    if (
      model.visibility !== "list" ||
      typeof model.slug !== "string" ||
      typeof model.display_name !== "string"
    )
      return [];
    return [{ slug: model.slug, displayName: model.display_name }];
  });
}

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

async function runPrompt(model: string, messages: ChatMessage[]) {
  const credential = await getUsableCredential();
  const response = await fetch(`${resource}/responses`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${credential.accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: messages.map(({ role, content }) => ({ role, content })),
      store: false,
      stream: true,
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok || !response.body) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`ChatGPT request failed (${response.status})${detail ? `: ${detail}` : ""}`);
  }

  let buffer = "";
  let result = "";
  let completed = false;
  const decoder = new TextDecoder();
  const reader = response.body.getReader();
  const consumeLine = (line: string) => {
    if (!line.startsWith("data: ")) return;
    const rawEvent = line.slice(6).trim();
    if (!rawEvent || rawEvent === "[DONE]") return;
    let event: {
      type?: string;
      delta?: string;
      response?: { error?: { code?: string; message?: string } };
    };
    try {
      event = JSON.parse(rawEvent) as typeof event;
    } catch {
      return;
    }
    if (event.type === "response.output_text.delta" && typeof event.delta === "string")
      result += event.delta;
    if (event.type === "response.completed") completed = true;
    if (
      event.type === "response.failed" ||
      event.type === "response.incomplete" ||
      event.type === "error"
    ) {
      throw new Error(event.response?.error?.message ?? "ChatGPT could not complete the response.");
    }
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) consumeLine(line);
      if (done) break;
    }
    if (buffer) consumeLine(buffer);
  } finally {
    reader.releaseLock();
  }
  if (!completed) throw new Error("The ChatGPT response ended before completion.");
  return result;
}

export function chatgptLocalApi(): Plugin {
  return {
    name: "bikkuri-chatgpt-local-api",
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const port = server.httpServer?.address();
        const actualPort =
          typeof port === "object" && port ? port.port : (server.config.server.port ?? 5173);
        const url = new URL(request.url ?? "/", `http://127.0.0.1:${actualPort}`);
        if (url.pathname === "/auth/callback" && request.method === "GET") {
          await handleCallback(request, response, actualPort);
          return;
        }
        if (!url.pathname.startsWith("/api/chatgpt/")) {
          next();
          return;
        }
        if (!isAllowedOrigin(request, actualPort)) {
          respondError(response, 403, "Local requests must come from this bikkuri.blog window.");
          return;
        }

        try {
          if (url.pathname === "/api/chatgpt/session" && request.method === "GET") {
            const credential = await readCredential();
            respondJson(response, 200, {
              connected: Boolean(credential),
              email: credential?.email ?? null,
              canRunPrompts: Boolean(credential?.scopes.includes("chatgpt.tokens.use.direct")),
            });
            return;
          }
          if (url.pathname === "/api/chatgpt/sign-in" && request.method === "POST") {
            const state = randomBytes(32).toString("base64url");
            const nonce = randomBytes(32).toString("base64url");
            const verifier = randomBytes(32).toString("base64url");
            const challenge = createHash("sha256").update(verifier).digest("base64url");
            const redirectUri = `http://127.0.0.1:${actualPort}/auth/callback`;
            const registration = await readRegistration();
            const clientId = registration?.clientId ?? "dynamic_agent_client";
            pendingAuthorizations.set(state, {
              clientId,
              nonce,
              verifier,
              redirectUri,
              createdAt: Date.now(),
            });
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
            respondJson(response, 200, { authorizationUrl: authorization.toString() });
            return;
          }
          if (url.pathname === "/api/chatgpt/sign-out" && request.method === "POST") {
            const credential = await readCredential();
            const remoteRevocationConfirmed = credential
              ? await revokeCredential(credential)
              : true;
            await deleteCredential();
            respondJson(response, 200, { connected: false, remoteRevocationConfirmed });
            return;
          }
          if (url.pathname === "/api/chatgpt/models" && request.method === "GET") {
            respondJson(response, 200, { models: await listModels() });
            return;
          }
          if (url.pathname === "/api/chatgpt/responses" && request.method === "POST") {
            const body = await readJson(request);
            if (typeof body.model !== "string" || body.model.length > 200) {
              respondError(response, 400, "Choose a valid model.");
              return;
            }
            if (
              !Array.isArray(body.messages) ||
              body.messages.length === 0 ||
              body.messages.length > 40
            ) {
              respondError(response, 400, "Send between 1 and 40 messages.");
              return;
            }
            const messages: ChatMessage[] = [];
            let totalCharacters = 0;
            for (const item of body.messages) {
              if (
                typeof item !== "object" ||
                item === null ||
                (item.role !== "user" && item.role !== "assistant") ||
                typeof item.content !== "string" ||
                !item.content.trim() ||
                item.content.length > (item.role === "user" ? 12_000 : 48_000)
              ) {
                respondError(response, 400, "Each message must have a role and valid text length.");
                return;
              }
              totalCharacters += item.content.length;
              if (totalCharacters > 48_000) {
                respondError(
                  response,
                  400,
                  "The conversation is too long. Start a new conversation.",
                );
                return;
              }
              messages.push({ role: item.role, content: item.content });
            }
            if (messages.at(-1)?.role !== "user") {
              respondError(response, 400, "The latest message must be from the user.");
              return;
            }
            respondJson(response, 200, { result: await runPrompt(body.model, messages) });
            return;
          }
          respondError(response, 404, "Unknown ChatGPT operation.");
        } catch (error) {
          const message = error instanceof Error ? error.message : "ChatGPT request failed.";
          respondError(response, 502, message);
        }
      });
    },
  };
}
