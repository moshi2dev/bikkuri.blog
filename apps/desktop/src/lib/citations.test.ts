import { expect, test } from "vite-plus/test";
import { messageSegments } from "./citations";

test("turns citation ranges into linked text and preserves surrounding text", () => {
  expect(
    messageSegments("結果はこちら。参考情報です。", [
      {
        startIndex: 0,
        endIndex: 6,
        url: "https://example.com",
        title: "Example",
      },
    ]),
  ).toEqual([
    { text: "結果はこちら", url: "https://example.com", title: "Example" },
    { text: "。参考情報です。" },
  ]);
});

test("ignores empty and overlapping citation ranges", () => {
  expect(
    messageSegments("abcdef", [
      { startIndex: 1, endIndex: 1, url: "https://empty.example", title: "Empty" },
      { startIndex: 1, endIndex: 4, url: "https://first.example", title: "First" },
      { startIndex: 3, endIndex: 5, url: "https://overlap.example", title: "Overlap" },
    ]),
  ).toEqual([
    { text: "a" },
    { text: "bcd", url: "https://first.example", title: "First" },
    { text: "e", url: "https://overlap.example", title: "Overlap" },
    { text: "f" },
  ]);
});
