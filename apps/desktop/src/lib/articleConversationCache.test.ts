import { afterEach, expect, test, vi } from "vite-plus/test";
import {
  clearArticleConversation,
  readArticleConversation,
  saveArticleConversation,
} from "./articleConversationCache";
import type { Message } from "./conversation";

afterEach(() => vi.unstubAllGlobals());

test("記事ごとに対話を保存し、指定した記事の対話だけを削除する", () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  const messages: Message[] = [
    { role: "user", content: "質問" },
    { role: "assistant", content: "返答" },
  ];
  saveArticleConversation("first", messages);
  saveArticleConversation("second", messages);
  expect(readArticleConversation("first")).toEqual(messages);
  clearArticleConversation("first");
  expect(readArticleConversation("first")).toHaveLength(0);
  expect(readArticleConversation("second")).toHaveLength(2);
});
