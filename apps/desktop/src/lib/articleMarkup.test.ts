import { expect, test } from "vite-plus/test";
import { articleTextParts, articleUrl } from "./articleMarkup";

test("本文のMarkdownリンクを読み取り、URL中の括弧を保持する", () => {
  expect(articleTextParts("参照: ([観察ノート](https://example.org/walk_(spring)))")).toEqual([
    { text: "参照: (" },
    { text: "観察ノート", href: "https://example.org/walk_(spring)" },
    { text: ")" },
  ]);
});

test("HTTPSの画像とHTTPのリンクを許可し、スクリプトや資格情報を含むURLを拒否する", () => {
  expect(articleUrl("https://example.org/river.png", true)).toBe("https://example.org/river.png");
  expect(articleUrl("http://example.org/guide")).toBe("http://example.org/guide");
  expect(articleUrl("http://example.org/river.png", true)).toBeUndefined();
  expect(articleUrl("javascript:alert(1)")).toBeUndefined();
  expect(articleUrl("https://name:secret@example.org/river.png", true)).toBeUndefined();
});
