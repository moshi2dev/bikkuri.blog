import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

const mocks = vi.hoisted(() => ({ getUsableCredential: vi.fn() }));

vi.mock("@bikkuri/chatgpt/credentials", () => ({ getUsableCredential: mocks.getUsableCredential }));

import { ERROR_CODES } from "../../src/lib/errors.ts";
import { listModels, runPrompt } from "./responses.ts";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getUsableCredential.mockResolvedValue({ accessToken: "access-token" });
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => vi.unstubAllGlobals());

test("利用可能な可視モデルだけを一覧にする", async () => {
  vi.mocked(fetch).mockResolvedValue(
    new Response(
      JSON.stringify({
        models: [
          { slug: "visible", display_name: "Visible", visibility: "list" },
          { slug: "hidden", display_name: "Hidden", visibility: "private" },
          { slug: "invalid", visibility: "list" },
        ],
      }),
      { status: 200 },
    ),
  );

  await expect(listModels()).resolves.toEqual([{ slug: "visible", displayName: "Visible" }]);
});

test("model 一覧取得に失敗したら対応するエラーコードを返す", async () => {
  vi.mocked(fetch).mockResolvedValue(new Response("upstream detail", { status: 503 }));

  await expect(listModels()).rejects.toThrow(ERROR_CODES.MODEL_LIST_FAILED);
});

test("Responses API の失敗詳細を画面に返さず共通エラーコードにする", async () => {
  vi.mocked(fetch).mockResolvedValue(new Response("private upstream detail", { status: 429 }));

  await expect(
    runPrompt("example-model", [{ role: "user", content: "質問" }], false),
  ).rejects.toThrow(ERROR_CODES.REQUEST_FAILED);
});
