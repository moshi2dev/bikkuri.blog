import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { chmod, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { AsyncEntry } from "@napi-rs/keyring";
import { createSingleFlight } from "./single-flight.ts";
import { exchangeToken, resource } from "./token.ts";

export type Credential = {
  clientId: string;
  subject: string;
  email: string | null;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scopes: string[];
};

export type Registration = {
  clientId: string;
  subject: string;
};

const configDirectory = join(homedir(), ".config", "bikkuri.blog");
const registrationPath = join(configDirectory, "chatgpt-registration.json");
const hostIdPath = join(configDirectory, "host-id");
const refreshSingleFlight = createSingleFlight<Credential>();

function getCredentialEntry() {
  // access token と refresh token は OS の資格情報ストアに保存し、平文ファイルには置かない
  return new AsyncEntry("bikkuri.blog", "chatgpt", {
    linux: { store: "secret-service" },
  });
}

export async function readCredential(): Promise<Credential | null> {
  const value = await getCredentialEntry().getPassword();
  if (!value) return null;
  const data: unknown = JSON.parse(value);
  if (
    !isRegistration(data) ||
    !("email" in data && (typeof data.email === "string" || data.email === null)) ||
    !("accessToken" in data && typeof data.accessToken === "string") ||
    !("refreshToken" in data && typeof data.refreshToken === "string") ||
    !("expiresAt" in data && typeof data.expiresAt === "number") ||
    !(
      "scopes" in data &&
      Array.isArray(data.scopes) &&
      data.scopes.every((scope: unknown) => typeof scope === "string")
    )
  )
    throw new Error("Invalid ChatGPT credential");
  return {
    clientId: data.clientId,
    subject: data.subject,
    email: data.email,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    expiresAt: data.expiresAt,
    scopes: data.scopes,
  };
}

export async function writeCredential(credential: Credential) {
  await getCredentialEntry().setPassword(JSON.stringify(credential));
}

export async function deleteCredential() {
  await getCredentialEntry().deletePassword();
}

function isRegistration(value: unknown): value is Registration {
  return (
    typeof value === "object" &&
    value !== null &&
    "clientId" in value &&
    typeof value.clientId === "string" &&
    "subject" in value &&
    typeof value.subject === "string"
  );
}

export async function readRegistration(): Promise<Registration | null> {
  try {
    const data: unknown = JSON.parse(await readFile(registrationPath, "utf8"));
    if (!isRegistration(data)) throw new Error("Invalid ChatGPT registration");
    return data;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function writeRegistration(registration: Registration) {
  await mkdir(configDirectory, { recursive: true, mode: 0o700 });
  await chmod(configDirectory, 0o700);
  const temporaryPath = `${registrationPath}.${randomUUID()}.tmp`;
  // 登録情報はトークンを含まないが、他ユーザーに読まれないよう限定権限で置き換える
  await writeFile(temporaryPath, JSON.stringify(registration), { mode: 0o600, flag: "wx" });
  await rename(temporaryPath, registrationPath);
}

export async function getHostId(): Promise<string> {
  try {
    return (await readFile(hostIdPath, "utf8")).trim();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  await mkdir(configDirectory, { recursive: true, mode: 0o700 });
  await chmod(configDirectory, 0o700);
  // 同時に初回起動しても、作成に成功した一つの ID を全プロセスで共有する
  const hostId = `urn:uuid:${randomUUID()}`;
  try {
    await writeFile(hostIdPath, hostId, { mode: 0o600, flag: "wx" });
    return hostId;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    return (await readFile(hostIdPath, "utf8")).trim();
  }
}

export async function revokeCredential(credential: Credential): Promise<boolean> {
  const issuer = "https://auth.openai.com";
  try {
    const discoveryResponse = await fetch(`${issuer}/.well-known/openid-configuration`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!discoveryResponse.ok) return false;
    const discovery: unknown = await discoveryResponse.json();
    if (typeof discovery !== "object" || !discovery || !("revocation_endpoint" in discovery))
      return false;
    if (
      typeof discovery.revocation_endpoint !== "string" ||
      new URL(discovery.revocation_endpoint).origin !== issuer
    )
      return false;
    for (const [attempt, delay] of [250, 500, 750].entries()) {
      try {
        const response = await fetch(discovery.revocation_endpoint, {
          method: "POST",
          redirect: "error",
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
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  } catch {
    return false;
  }
  return false;
}

export class ChatGptPromptAccessError extends Error {}

function ensurePromptAccess(credential: Credential | null): asserts credential is Credential {
  if (!credential || !credential.scopes.includes("chatgpt.tokens.use.direct")) {
    throw new ChatGptPromptAccessError("PROMPT_ACCESS_REQUIRED");
  }
}

export async function getUsableCredential(): Promise<Credential> {
  const credential = await readCredential();
  ensurePromptAccess(credential);
  if (credential.expiresAt > Date.now() + 60_000) return credential;

  return refreshSingleFlight(async () => {
    const latest = await readCredential();
    ensurePromptAccess(latest);
    if (latest.expiresAt > Date.now() + 60_000) return latest;

    const token = await exchangeToken(
      new URLSearchParams({
        grant_type: "refresh_token",
        client_id: latest.clientId,
        refresh_token: latest.refreshToken,
        resource,
      }),
    );
    if (
      typeof token.access_token !== "string" ||
      typeof token.refresh_token !== "string" ||
      typeof token.expires_in !== "number" ||
      !Number.isFinite(token.expires_in) ||
      token.expires_in <= 0
    ) {
      throw new Error("CREDENTIAL_REFRESH_FAILED");
    }
    const refreshed: Credential = {
      ...latest,
      accessToken: token.access_token,
      refreshToken: token.refresh_token,
      expiresAt: Date.now() + token.expires_in * 1000,
      scopes:
        typeof token.scope === "string" ? token.scope.split(" ").filter(Boolean) : latest.scopes,
    };
    ensurePromptAccess(refreshed);
    const current = await readCredential();
    if (current?.refreshToken !== latest.refreshToken) {
      throw new ChatGptPromptAccessError("PROMPT_ACCESS_REQUIRED");
    }
    await writeCredential(refreshed);
    return refreshed;
  });
}
