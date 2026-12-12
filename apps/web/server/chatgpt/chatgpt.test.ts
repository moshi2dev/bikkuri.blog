import { expect, test } from "vite-plus/test";
import { isAllowedOrigin, validateChatMessages } from "./validation";

test("待ち受け中のローカルオリジンだけを許可する", () => {
  expect(isAllowedOrigin("127.0.0.1:4173", "http://127.0.0.1:4173", "POST", 4173)).toBe(true);
  expect(isAllowedOrigin("localhost:4173", "http://localhost:4173", "POST", 4173)).toBe(true);
  expect(isAllowedOrigin("localhost:4173", "http://127.0.0.1:4173", "POST", 4173)).toBe(false);
  expect(isAllowedOrigin("localhost:5173", "http://localhost:5173", "POST", 4173)).toBe(false);
  expect(isAllowedOrigin("127.0.0.1:4173", "http://evil.example", "POST", 4173)).toBe(false);
  expect(isAllowedOrigin("127.0.0.1:4173", undefined, "GET", 4173)).toBe(true);
  expect(isAllowedOrigin("127.0.0.1:4173", undefined, "POST", 4173)).toBe(false);
});

test("上限内の会話履歴を受け付ける", () => {
  const result = validateChatMessages([
    { role: "user", content: "こんにちは" },
    { role: "assistant", content: "こんにちは。" },
    { role: "user", content: "続けて" },
  ]);

  expect(result).toEqual({
    ok: true,
    messages: [
      { role: "user", content: "こんにちは" },
      { role: "assistant", content: "こんにちは。" },
      { role: "user", content: "続けて" },
    ],
  });
});

test("不正な会話、上限超過、ユーザー発言で終わらない履歴を拒否する", () => {
  expect(validateChatMessages(null).ok).toBe(false);
  expect(validateChatMessages([]).ok).toBe(false);
  expect(validateChatMessages([{ role: "system", content: "hidden instruction" }]).ok).toBe(false);
  expect(validateChatMessages([{ role: "user", content: " " }]).ok).toBe(false);
  expect(validateChatMessages([{ role: "assistant", content: "answer" }]).ok).toBe(false);
  expect(validateChatMessages([{ role: "user", content: "x".repeat(12_001) }]).ok).toBe(false);
  expect(
    validateChatMessages([
      { role: "assistant", content: "x".repeat(36_001) },
      { role: "user", content: "y".repeat(12_000) },
    ]).ok,
  ).toBe(false);
  expect(
    validateChatMessages(Array.from({ length: 41 }, () => ({ role: "user", content: "x" }))).ok,
  ).toBe(false);
});
