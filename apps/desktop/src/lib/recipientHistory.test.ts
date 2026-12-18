import { afterEach, expect, test, vi } from "vite-plus/test";
import { loadRecipients, rememberRecipient } from "./recipientHistory";

afterEach(() => vi.unstubAllGlobals());

test("送金先を最近使った順に残し、大文字小文字だけが違う同じ口座はまとめる", () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  const first = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
  const second = "0x3333333333333333333333333333333333333333";
  rememberRecipient(first.toLowerCase());
  rememberRecipient(second);
  expect(loadRecipients()).toEqual([second, first.toLowerCase()]);
  rememberRecipient(first);
  rememberRecipient(undefined);
  rememberRecipient("invalid");
  expect(loadRecipients()).toEqual([first, second]);
});

test("履歴が壊れている場合や保存できない場合でも投稿を妨げない", () => {
  vi.stubGlobal("localStorage", {
    getItem: () => "broken",
    setItem: () => {
      throw new Error("quota");
    },
  });
  expect(loadRecipients()).toEqual([]);
  expect(() => rememberRecipient("0x3333333333333333333333333333333333333333")).not.toThrow();
});
