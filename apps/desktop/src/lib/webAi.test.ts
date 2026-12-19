import { afterEach, expect, test, vi } from "vite-plus/test";
import { webAi } from "./webAi";

const model = { slug: "gpt-oss-120b", displayName: "gpt-oss-120b" };
const prompt = {
  model: model.slug,
  article: true,
  webSearch: true,
  messages: [{ role: "user" as const, content: "桜" }],
};

afterEach(() => vi.unstubAllGlobals());

test("モデル一覧を取得し、文字の途中で分割された SSE を差分と出典に復元する", async () => {
  const citations = [{ url: "https://example.org/", title: "桜", startIndex: 0, endIndex: 1 }];
  const text =
    "event: delta\ndata: 桜\ndata: 花\n\nevent: done\ndata: " +
    JSON.stringify({ citations }) +
    "\n\n";
  const body = new ReadableStream({
    start(controller) {
      for (const byte of new TextEncoder().encode(text)) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json([model]))
    .mockResolvedValueOnce(new Response(body));
  vi.stubGlobal("fetch", request);
  expect(await webAi.listModels()).toEqual([model]);
  const onDelta = vi.fn();
  expect(await webAi.runPrompt(prompt, onDelta)).toMatchObject({ text: "桜\n花", citations });
  expect(onDelta).toHaveBeenCalledWith("桜\n花");
  expect(request).toHaveBeenCalledWith(
    "/api/prompt",
    expect.objectContaining({ body: JSON.stringify(prompt) }),
  );
});

test("途中で切れたストリームやエラーを通知する", async () => {
  for (const result of [
    "event: delta\ndata: 途中\n\n",
    "event: error\ndata: RESPONSE_FAILED\n\n",
  ]) {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(result)));
    await expect(webAi.runPrompt(prompt, vi.fn())).rejects.toThrow("RESPONSE_FAILED");
  }
});
