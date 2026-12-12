import { expect, test } from "vite-plus/test";
import { readArticleEvents } from "../../src/soundtrack/article-events";
import { articleEvents } from "./article-events";

test("the browser reads an article block before the server completes the SSE response", async () => {
  const gate = Promise.withResolvers<void>();
  const visible = Promise.withResolvers<void>();
  const response = articleEvents(async (send) => {
    send({ type: "sources", sources: [{ title: "資料", url: "https://example.org/" }] });
    send({ type: "title", title: "osu!の譜面" });
    send({ type: "block", block: { kind: "paragraph", text: "実際の譜面を調べる" } });
    await gate.promise;
    send({ type: "complete" });
  });
  const reading = readArticleEvents(
    response,
    ({ blocks }) => {
      if (blocks.length) visible.resolve();
    },
    () => {},
  );
  await visible.promise;
  gate.resolve();
  await expect(reading).resolves.toBeUndefined();
});

test("an interrupted SSE response is not treated as a finished article", async () => {
  const response = articleEvents(async (send) => {
    send({ type: "title", title: "途中の記事" });
    send({ type: "error", code: "generation_failed" });
  });
  await expect(
    readArticleEvents(
      response,
      () => {},
      () => {},
    ),
  ).rejects.toThrow();
});

test("does not render an article that did not receive web sources", async () => {
  const response = articleEvents(async (send) => {
    send({ type: "title", title: "出典なし" });
    send({ type: "block", block: { kind: "paragraph", text: "確認していない事実" } });
    send({ type: "complete" });
  });
  await expect(
    readArticleEvents(
      response,
      () => {},
      () => {},
    ),
  ).rejects.toThrow();
});
