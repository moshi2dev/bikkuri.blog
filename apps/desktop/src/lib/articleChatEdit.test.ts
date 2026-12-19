import { expect, it } from "vite-plus/test";
import { parseArticleChatReply } from "./articleChatEdit";

const reply = (value: unknown) =>
  `更新しました。\n\`\`\`article-edits\n${JSON.stringify(value)}\n\`\`\``;

it("separates article edits from the conversation", () => {
  const edits = [{ index: 1, html: "<section><mark>記事</mark></section>" }];
  expect(parseArticleChatReply(reply(edits), 2)).toEqual({ answer: "更新しました。", edits });
});

it("keeps quotations in ordinary replies without editing the article", () => {
  expect(parseArticleChatReply("> 記事の原文", 1).edits).toEqual([]);
});

it("rejects missing and duplicate targets", () => {
  const edit = { index: 0, html: "<section>記事</section>" };
  expect(() => parseArticleChatReply(reply([{ ...edit, index: 1 }]), 1)).toThrow();
  expect(() => parseArticleChatReply(reply([edit, edit]), 2)).toThrow();
});
