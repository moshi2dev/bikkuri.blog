import { expect, test } from "vite-plus/test";
import { readArticleEvents } from "../../src/soundtrack/article-events";
import { articleEvents } from "./article-events";

test("配信の完了を待たずに記事のブロックを表示する", async () => {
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

test("出典と本文を受信しても完了前の切断は失敗とする", async () => {
  const response = articleEvents(async (send) => {
    send({ type: "sources", sources: [{ title: "資料", url: "https://example.org/" }] });
    send({ type: "title", title: "途中の記事" });
    send({ type: "block", block: { kind: "paragraph", text: "途中の本文" } });
  });
  await expect(
    readArticleEvents(
      response,
      () => {},
      () => {},
    ),
  ).rejects.toThrow();
});

test("出典を受け取らなかった記事を拒否する", async () => {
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
