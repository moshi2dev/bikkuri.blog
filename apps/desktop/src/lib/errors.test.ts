import { expect, test } from "vite-plus/test";
import { getErrorMessage } from "./errors";

test("既知のエラーコードに対応するメッセージを返す", () => {
  expect(getErrorMessage(new Error("PROMPT_ACCESS_REQUIRED"), "REQUEST_FAILED")).toBe(
    "ChatGPT のプラン利用を許可して再接続してください。",
  );
});

test("未知のエラーコードには既定のメッセージを返す", () => {
  expect(getErrorMessage(new Error("unexpected"), "REQUEST_FAILED")).toBe(
    "ChatGPT のリクエストに失敗しました。",
  );
});
