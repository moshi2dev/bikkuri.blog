import { expect, test } from "vite-plus/test";
import { getErrorMessage } from "./errors";

test("maps a known error code to its display message", () => {
  expect(getErrorMessage(new Error("PROMPT_ACCESS_REQUIRED"), "REQUEST_FAILED")).toBe(
    "ChatGPT のプラン利用を許可して再接続してください。",
  );
});

test("uses the fallback message for an unknown error code", () => {
  expect(getErrorMessage(new Error("unexpected"), "REQUEST_FAILED")).toBe(
    "ChatGPT のリクエストに失敗しました。",
  );
});
