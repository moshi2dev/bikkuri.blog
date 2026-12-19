import { expect, it } from "vite-plus/test";
import { articleChatContext, parseArticleChatReply } from "./articleChatEdit";

const reply = (value: unknown) =>
  `更新しました。\n\`\`\`article-edits\n${JSON.stringify(value)}\n\`\`\``;

it("separates article edits from the conversation", () => {
  const edits = [{ index: 1, html: "<section><mark>記事</mark></section>" }];
  expect(parseArticleChatReply(reply(edits), 2)).toEqual({
    answer: "更新しました。",
    changes: { edits },
  });
});

it("keeps quotations in ordinary replies without editing the article", () => {
  expect(parseArticleChatReply("> 記事の原文", 1).changes).toEqual({ edits: [] });
});

it("applies presentation changes separately from article HTML", () => {
  const css = "body { background: #1a0033; }";
  expect(parseArticleChatReply(`更新しました。\n\`\`\`article-style\n${css}\n\`\`\``, 1)).toEqual({
    answer: "更新しました。",
    changes: { edits: [], css },
  });
});

it("routes a full rewrite to article generation instead of displaying the routing response", () => {
  expect(parseArticleChatReply("ARTICLE_REGENERATE\n", 1)).toEqual({
    answer: "",
    changes: { edits: [] },
    regenerate: true,
  });
});

it("keeps chat context within the user message limit", () => {
  const text = "記事".repeat(1000);
  const blocks = Array.from({ length: 20 }, () => ({ html: `<section>${text}</section>`, text }));
  expect(articleChatContext({ css: "", blocks, citations: [] }).length).toBeLessThanOrEqual(12_000);
});

it("rejects missing and duplicate targets", () => {
  const edit = { index: 0, html: "<section>記事</section>" };
  expect(() => parseArticleChatReply(reply([{ ...edit, index: 1 }]), 1)).toThrow();
  expect(() => parseArticleChatReply(reply([edit, edit]), 2)).toThrow();
});
