import { expect, test } from "vite-plus/test";
import { messageSegments } from "./citations";

test("converts citation ranges to links and preserves surrounding text", () => {
  expect(
    messageSegments("結果はこちら。参考情報です。", [
      {
        startIndex: 0,
        endIndex: 6,
        url: "https://example.com",
        title: "例",
      },
    ]),
  ).toEqual([
    { text: "結果はこちら", url: "https://example.com", title: "例" },
    { text: "。参考情報です。" },
  ]);
});

test("ignores empty ranges and splits overlapping citations", () => {
  expect(
    messageSegments("あいうえお", [
      { startIndex: 1, endIndex: 1, url: "https://empty.example", title: "空" },
      { startIndex: 1, endIndex: 4, url: "https://first.example", title: "先" },
      { startIndex: 3, endIndex: 5, url: "https://overlap.example", title: "重複" },
    ]),
  ).toEqual([
    { text: "あ" },
    { text: "いうえ", url: "https://first.example", title: "先" },
    { text: "お", url: "https://overlap.example", title: "重複" },
  ]);
});
