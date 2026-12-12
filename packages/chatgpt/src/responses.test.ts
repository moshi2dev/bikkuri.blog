import { expect, test } from "vite-plus/test";
import { readChatGptStream } from "./responses";

test("Web検索の完了と引用を本文とは別に返す", async () => {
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

test("分割されたUTF-8の文字を復元し、失敗した応答を破棄する", async () => {
  const encoder = new TextEncoder();
  const response = [
    'data: {"type":"response.output_text.delta","delta":"びっくり 🌏"}\n',
    'data: {"type":"response.completed"}\n',
  ].join("");
  const bytes = encoder.encode(response);
  const marker = encoder.encode("🌏");
  const markerIndex = bytes.findIndex((_, index) =>
    marker.every((byte, offset) => bytes[index + offset] === byte),
  );
  const splitIndex = markerIndex + 2;
  const chunks = [bytes.slice(0, splitIndex), bytes.slice(splitIndex)];
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(chunk));
      controller.close();
    },
  });

  expect((await readChatGptStream(stream)).text).toBe("びっくり 🌏");
  const failedStream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(
        encoder.encode(
          'data: {"type":"response.failed","response":{"error":{"message":"failed"}}}\n',
        ),
      );
      controller.close();
    },
  });
  await expect(readChatGptStream(failedStream)).rejects.toThrow();
});

test("完了イベントのない応答を記事として扱わない", async () => {
  const response = new Response('data: {"type":"response.output_text.delta","delta":"途中"}\n\n');
  if (!response.body) throw new Error();
  await expect(readChatGptStream(response.body)).rejects.toThrow();
});
