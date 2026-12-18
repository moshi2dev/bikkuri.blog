import { expect, test } from "vite-plus/test";
import { createArticleLink, parseArticleLink } from "./articleLinks";

const address = `30023:${"a".repeat(64)}:記事 / メモ`;
const relay = "wss://relay.example.com/";

test("共有リンクから記事と投稿先を復元する", () => {
  expect(parseArticleLink(createArticleLink(address, relay))).toEqual({ address, relay });
});

test("記事を開くURL以外や接続できない形式のリレーを拒否する", () => {
  expect(parseArticleLink("bikkuri://open/")).toBeUndefined();
  expect(parseArticleLink(createArticleLink("invalid", relay))).toBeUndefined();
  expect(parseArticleLink(createArticleLink(address, "https://relay.example.com"))).toBeUndefined();
  expect(
    parseArticleLink(createArticleLink(address, "wss://user@relay.example.com/")),
  ).toBeUndefined();
});
