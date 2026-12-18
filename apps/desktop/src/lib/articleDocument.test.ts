import { expect, test } from "vite-plus/test";
import { parseArticleDocument } from "./articleDocument";

test("HTMLとCSSを持つ記事を読み取る", () => {
  const article = { html: "<article><h1>川沿いの朝</h1></article>", css: "h1 { color: navy; }" };
  expect(parseArticleDocument(JSON.stringify(article))).toEqual(article);
});

test.each([
  "記事の本文だけ",
  "null",
  '{"html":"<article></article>"}',
  '{"html":" ","css":"body {}"}',
  '{"html":"<article></article>","css":false}',
  JSON.stringify({ html: `<article>${"x".repeat(48_000)}</article>`, css: "body {}" }),
])("不完全な、または大きすぎる記事を読み取らない", (text) => {
  expect(parseArticleDocument(text)).toBeUndefined();
});
