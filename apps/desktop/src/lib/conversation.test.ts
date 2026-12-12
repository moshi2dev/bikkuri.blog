import { expect, test } from "vite-plus/test";
import { recentConversation, type Message } from "./conversation";

test("keeps the latest 19 turns and includes the next message", () => {
  const history = Array.from({ length: 24 }, (_, index) => [
    { role: "user" as const, content: `質問 ${index}` },
    { role: "assistant" as const, content: `回答 ${index}` },
  ]).flat();

  const conversation = recentConversation(history, { role: "user", content: "次の質問" });

  expect(conversation).toHaveLength(39);
  expect(conversation[0].content).toBe("質問 5");
  expect(conversation.at(-1)).toEqual({ role: "user", content: "次の質問" });
});

test("omits older turns that exceed the character limit", () => {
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
