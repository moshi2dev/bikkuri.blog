import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { beforeEach, expect, test, vi } from "vite-plus/test";

const mocks = vi.hoisted(() => ({
  getHostId: vi.fn(),
  readRegistration: vi.fn(),
  writeCredential: vi.fn(),
  writeRegistration: vi.fn(),
  exchangeToken: vi.fn(),
  verifyIdentityToken: vi.fn(),
}));

vi.mock("@bikkuri/chatgpt/credentials", () => ({
  getHostId: mocks.getHostId,
  readRegistration: mocks.readRegistration,
  writeCredential: mocks.writeCredential,
  writeRegistration: mocks.writeRegistration,
}));
vi.mock("@bikkuri/chatgpt/token", () => ({
  exchangeToken: mocks.exchangeToken,
  issuer: "https://auth.openai.com",
  resource: "https://api.openai.com/v1",
  scopes: "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct",
  verifyIdentityToken: mocks.verifyIdentityToken,
}));

import { createAuthorizationUrl, handleCallback } from "./oauth.ts";

beforeEach(() => vi.clearAllMocks());

function createCallback(state: string) {
  const captured: { status?: number; headers?: Record<string, string> } = {};
  const response = {
    writeHead: (status: number, headers: Record<string, string>) => {
      captured.status = status;
      captured.headers = headers;
    },
    end: () => undefined,
  } as unknown as ServerResponse;
  const request = {
    headers: { host: "127.0.0.1:4173" },
    url: `/auth/callback?state=${encodeURIComponent(state)}&code=認可コード&client_id=client-123`,
  } as IncomingMessage;
  return { request, response, captured };
}

test("認証 URL に state と PKCE challenge を設定する", async () => {
  mocks.readRegistration.mockResolvedValue({ clientId: "client-123", subject: "account-123" });
  mocks.getHostId.mockResolvedValue("urn:uuid:host-123");

  const authorizationUrl = new URL(await createAuthorizationUrl(4173, true));

  expect(authorizationUrl.origin).toBe("https://auth.openai.com");
  expect(authorizationUrl.searchParams.get("client_id")).toBe("client-123");
  expect(authorizationUrl.searchParams.get("redirect_uri")).toBe(
    "http://127.0.0.1:4173/auth/callback",
  );
  expect(authorizationUrl.searchParams.get("ext_agent_host_id")).toBe("urn:uuid:host-123");
  expect(authorizationUrl.searchParams.get("code_challenge_method")).toBe("S256");
  expect(authorizationUrl.searchParams.get("state")).toMatch(/^[\w-]{43}$/);
  expect(authorizationUrl.searchParams.get("nonce")).toMatch(/^[\w-]{43}$/);
  expect(authorizationUrl.searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);
});

test("state を一度だけ受け付け、PKCE と nonce を検証して資格情報を保存する", async () => {
  mocks.readRegistration.mockResolvedValue({ clientId: "client-123", subject: "account-123" });
  mocks.getHostId.mockResolvedValue("urn:uuid:host-123");
  mocks.exchangeToken.mockResolvedValue({
    id_token: "identity-token",
    access_token: "access-token",
    refresh_token: "refresh-token",
    expires_in: 3600,
    scope: "openid chatgpt.tokens.use.direct",
  });
  mocks.verifyIdentityToken.mockResolvedValue({ sub: "account-123", email: "user@example.com" });
  const authorizationUrl = new URL(await createAuthorizationUrl(4173, true));
  const state = authorizationUrl.searchParams.get("state")!;
  const { request, response, captured } = createCallback(state);

  await handleCallback(request, response, 4173);

  const tokenRequest = mocks.exchangeToken.mock.calls[0][0] as URLSearchParams;
  const verifier = tokenRequest.get("code_verifier")!;
  expect(createHash("sha256").update(verifier).digest("base64url")).toBe(
    authorizationUrl.searchParams.get("code_challenge"),
  );
  expect(tokenRequest.get("code")).toBe("認可コード");
  expect(mocks.verifyIdentityToken).toHaveBeenCalledWith(
    "identity-token",
    "client-123",
    authorizationUrl.searchParams.get("nonce"),
  );
  expect(mocks.writeCredential).toHaveBeenCalledWith(
    expect.objectContaining({
      clientId: "client-123",
      subject: "account-123",
      accessToken: "access-token",
      refreshToken: "refresh-token",
      scopes: ["openid", "chatgpt.tokens.use.direct"],
    }),
  );
  expect(captured.status).toBe(303);
  expect(captured.headers?.location).toBe("bikkuri://auth/callback?chatgpt=connected");

  const replay = createCallback(state);
  await handleCallback(replay.request, replay.response, 4173);
  expect(replay.captured.headers?.location).toBe("/?chatgpt=expired_sign_in");
  expect(mocks.exchangeToken).toHaveBeenCalledTimes(1);
});

test("プラン利用 scope が許可されない場合は再接続を案内する", async () => {
  mocks.readRegistration.mockResolvedValue({ clientId: "client-123", subject: "account-123" });
  mocks.getHostId.mockResolvedValue("urn:uuid:host-123");
  mocks.exchangeToken.mockResolvedValue({
    id_token: "identity-token",
    access_token: "access-token",
    refresh_token: "refresh-token",
    expires_in: 3600,
    scope: "openid profile",
  });
  mocks.verifyIdentityToken.mockResolvedValue({ sub: "account-123" });
  const authorizationUrl = new URL(await createAuthorizationUrl(4173, true));
  const callback = createCallback(authorizationUrl.searchParams.get("state")!);

  await handleCallback(callback.request, callback.response, 4173);

  expect(callback.captured.headers?.location).toBe(
    "bikkuri://auth/callback?chatgpt=plan_usage_disabled",
  );
  expect(mocks.writeCredential).toHaveBeenCalledWith(
    expect.objectContaining({ scopes: ["openid", "profile"] }),
  );
});

test("保存済みのアカウントと異なる場合は資格情報を保存しない", async () => {
  mocks.readRegistration.mockResolvedValue({ clientId: "client-123", subject: "account-123" });
  mocks.getHostId.mockResolvedValue("urn:uuid:host-123");
  mocks.exchangeToken.mockResolvedValue({ id_token: "identity-token" });
  mocks.verifyIdentityToken.mockResolvedValue({ sub: "another-account" });
  const authorizationUrl = new URL(await createAuthorizationUrl(4173, true));
  const callback = createCallback(authorizationUrl.searchParams.get("state")!);

  await handleCallback(callback.request, callback.response, 4173);

  expect(callback.captured.headers?.location).toBe(
    "bikkuri://auth/callback?chatgpt=sign_in_failed",
  );
  expect(mocks.writeCredential).not.toHaveBeenCalled();
});
