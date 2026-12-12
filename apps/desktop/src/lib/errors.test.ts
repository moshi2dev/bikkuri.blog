import { expect, test } from "vite-plus/test";
import { getErrorMessage } from "./errors";

test("既知のエラーコードを日本語の表示文に変換する", () => {
  expect(getErrorMessage(new Error("PROMPT_ACCESS_REQUIRED"), "REQUEST_FAILED")).toBe(
    "ChatGPT のプラン利用を許可して再接続してください。",
  );
});

test("未知のエラーコードは指定された既定文に変換する", () => {
  expect(getErrorMessage(new Error("unexpected"), "REQUEST_FAILED")).toBe(
    "ChatGPT のリクエストに失敗しました。",
  );
});
