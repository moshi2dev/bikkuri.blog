import { beforeEach, expect, test, vi } from "vite-plus/test";

const mocks = vi.hoisted(() => {
  const state: { password: string | null } = { password: null };
  return {
    state,
    getPassword: vi.fn(async () => state.password),
    setPassword: vi.fn(async (value: string) => {
      state.password = value;
    }),
    deletePassword: vi.fn(async () => {
      state.password = null;
    }),
    exchangeToken: vi.fn(),
  };
});

vi.mock("@napi-rs/keyring", () => ({
  AsyncEntry: class {
    constructor(..._args: unknown[]) {}

    getPassword() {
      return mocks.getPassword();
    }

    setPassword(value: string) {
      return mocks.setPassword(value);
    }

    deletePassword() {
      return mocks.deletePassword();
    }
  },
}));
vi.mock("./token.ts", () => ({
  exchangeToken: mocks.exchangeToken,
  resource: "https://api.openai.com/v1",
}));

import {
  deleteCredential,
  getUsableCredential,
  readCredential,
  writeCredential,
  type Credential,
} from "./credentials.ts";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.state.password = null;
});

test("資格情報を secure store に保存し、読み取りと削除ができる", async () => {
  const credential: Credential = {
    clientId: "client-123",
    subject: "account-123",
    email: "user@example.com",
    accessToken: "access-token",
    refreshToken: "refresh-token",
    expiresAt: Date.now() + 60_000,
    scopes: ["chatgpt.tokens.use.direct"],
  };

  await writeCredential(credential);
  expect(await readCredential()).toEqual(credential);
  await deleteCredential();
  expect(await readCredential()).toBeNull();
  expect(mocks.deletePassword).toHaveBeenCalledOnce();
});

test("期限切れの token を更新して secure store に保存する", async () => {
  const credential: Credential = {
    clientId: "client-123",
    subject: "account-123",
    email: null,
    accessToken: "old-access-token",
    refreshToken: "old-refresh-token",
    expiresAt: 0,
    scopes: ["chatgpt.tokens.use.direct"],
  };
  mocks.state.password = JSON.stringify(credential);
  mocks.exchangeToken.mockResolvedValue({
    access_token: "new-access-token",
    refresh_token: "new-refresh-token",
    expires_in: 3600,
    scope: "chatgpt.tokens.use.direct profile",
  });

  const refreshed = await getUsableCredential();

  const tokenRequest = mocks.exchangeToken.mock.calls[0][0] as URLSearchParams;
  expect(tokenRequest.get("grant_type")).toBe("refresh_token");
  expect(tokenRequest.get("client_id")).toBe("client-123");
  expect(tokenRequest.get("refresh_token")).toBe("old-refresh-token");
  expect(refreshed).toMatchObject({
    accessToken: "new-access-token",
    refreshToken: "new-refresh-token",
    scopes: ["chatgpt.tokens.use.direct", "profile"],
  });
  expect(JSON.parse(mocks.state.password ?? "null")).toMatchObject(refreshed);
});

test("プラン利用 scope のない資格情報では prompt を実行できない", async () => {
  mocks.state.password = JSON.stringify({
    clientId: "client-123",
    subject: "account-123",
    email: null,
    accessToken: "access-token",
    refreshToken: "refresh-token",
    expiresAt: Date.now() + 60_000,
    scopes: ["openid"],
  } satisfies Credential);

  await expect(getUsableCredential()).rejects.toThrow("PROMPT_ACCESS_REQUIRED");
  expect(mocks.exchangeToken).not.toHaveBeenCalled();
});

test("token refresh の応答が不完全なら資格情報更新エラーを返す", async () => {
  mocks.state.password = JSON.stringify({
    clientId: "client-123",
    subject: "account-123",
    email: null,
    accessToken: "old-access-token",
    refreshToken: "old-refresh-token",
    expiresAt: 0,
    scopes: ["chatgpt.tokens.use.direct"],
  } satisfies Credential);
  mocks.exchangeToken.mockResolvedValue({ access_token: "new-access-token" });

  await expect(getUsableCredential()).rejects.toThrow("CREDENTIAL_REFRESH_FAILED");
});

test("更新中にサインアウトした場合は資格情報を復元しない", async () => {
  mocks.state.password = JSON.stringify({
    clientId: "client",
    subject: "subject",
    email: null,
    accessToken: "old",
    refreshToken: "old",
    expiresAt: 0,
    scopes: ["chatgpt.tokens.use.direct"],
  } satisfies Credential);
  mocks.exchangeToken.mockImplementationOnce(async () => {
    await deleteCredential();
    return { access_token: "new", refresh_token: "new", expires_in: 3600 };
  });
  await expect(getUsableCredential()).rejects.toThrow();
  expect(mocks.setPassword).not.toHaveBeenCalled();
  expect(await readCredential()).toBeNull();
});
