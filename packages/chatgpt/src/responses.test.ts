import { expect, test } from "vite-plus/test";
import { readChatGptStream } from "./responses";

test("shows web research as completed only after a completed search event and preserves citations", async () => {
  const events = [
    { type: "response.web_search_call.completed" },
    { type: "response.output_text.delta", delta: "本文" },
    {
      type: "response.output_text.annotation.added",
      annotation: {
        type: "url_citation",
        start_index: 0,
        end_index: 2,
        url: "https://example.org/source",
        title: "出典",
      },
    },
    { type: "response.completed" },
  ];
  const response = new Response(
    events.map((event) => `data:${JSON.stringify(event)}\n\n`).join(""),
  );
  if (!response.body) throw new Error("No response stream");
  const deltas: string[] = [];
  const result = await readChatGptStream(response.body, (text) => deltas.push(text));
  expect(result.webSearchCompleted).toBe(true);
  expect(result.citations).toHaveLength(1);
  expect(result.text).toBe(deltas.join(""));
});
