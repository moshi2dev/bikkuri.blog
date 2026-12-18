import { expect, test } from "vite-plus/test";
import { recentConversation, type Message } from "./conversation";

test("記事の文脈を一度だけ数えて48,000文字ちょうどの履歴を残す", () => {
  const context: Message = { role: "user", content: "c".repeat(10_000) };
  const turn: Message[] = [
    { role: "user", content: "u".repeat(8_000) },
    { role: "assistant", content: "a".repeat(29_999) },
  ];
  const question: Message = { role: "user", content: "q" };
  expect(recentConversation(turn, question, context)).toEqual([context, ...turn, question]);
  expect(recentConversation(turn, { ...question, content: "qq" }, context)).toEqual([
    context,
    { ...question, content: "qq" },
  ]);
});

test("直近 19 往復の会話に次のメッセージを加える", () => {
  const history = Array.from({ length: 24 }, (_, index) => [
    { role: "user" as const, content: `質問 ${index}` },
    { role: "assistant" as const, content: `回答 ${index}` },
  ]).flat();

  const conversation = recentConversation(history, { role: "user", content: "次の質問" });

  expect(conversation).toHaveLength(39);
  expect(conversation[0].content).toBe("質問 5");
  expect(conversation.at(-1)).toEqual({ role: "user", content: "次の質問" });
});

test("文字数の上限を超える古い会話を省く", () => {
  const history: Message[] = [
    { role: "user", content: "古い質問" },
    { role: "assistant", content: "古い回答" },
    { role: "user", content: "x".repeat(24_000) },
    { role: "assistant", content: "y".repeat(24_000) },
  ];

  expect(recentConversation(history, { role: "user", content: "次の質問" })).toEqual([
    { role: "user", content: "次の質問" },
  ]);
});
