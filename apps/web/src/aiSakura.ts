import { createParser } from "eventsource-parser";
import type { SSEStreamingApi } from "hono/streaming";
import type { WebEnv } from "./env";

type Bindings = Pick<WebEnv["Bindings"], "SAKURA_TOKEN">;
export type Message =
  | { role: "user" | "assistant" | "system"; content: string }
  | { role: "assistant"; content: null; tool_calls: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
type ChatOptions = {
  stream: boolean;
  tools?: {
    type: "function";
    function: { name: string; description: string; parameters: object };
  }[];
  tool_choice?: "required" | "auto";
};

// 長文の生成と会話に対応するモデルだけを公開する。
export const models = [
  "gpt-oss-120b",
  "preview/Qwen3.6-35B-A3B",
  "preview/gemma-4-31B-it",
  "preview/Kimi-K2.7-Code",
  "preview/GLM-5.3-Flash",
  "preview/DeepSeek-V4.1-Flash-1017",
].map((slug) => ({ slug, displayName: slug.replace("preview/", "") }));

export function isModel(model: string) {
  return models.some(({ slug }) => slug === model);
}

export async function chat(
  env: Bindings,
  model: string,
  messages: Message[],
  options: ChatOptions,
  signal = AbortSignal.timeout(300_000),
) {
  if (!isModel(model)) throw new Error("RESPONSE_MODEL_UNAVAILABLE");
  if (!env.SAKURA_TOKEN) throw new Error("RESPONSE_SERVICE_UNAVAILABLE");
  return fetch("https://api.ai.sakura.ad.jp/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.SAKURA_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      ...options,
      max_tokens: options.stream ? 16_384 : 4096,
    }),
    redirect: "manual",
    signal,
  });
}

export async function complete(env: Bindings, model: string, prompt: string) {
  const response = await chat(env, model, [{ role: "user", content: prompt }], { stream: false });
  if (!response.ok) throw new Error("RESPONSE_FAILED");
  const { choices } = (await response.json()) as {
    choices?: { finish_reason: string; message: { content?: string } }[];
  };
  const choice = choices?.[0];
  const content = choice?.message?.content;
  if (choice?.finish_reason !== "stop" || typeof content !== "string" || !content.trim())
    throw new Error("RESPONSE_FAILED");
  return content.trim();
}

export async function streamChat(body: ReadableStream<Uint8Array>, stream: SSEStreamingApi) {
  let text = "";
  let finished = false;
  const parser = createParser({
    maxBufferSize: 256_000,
    onEvent({ data }) {
      if (data === "[DONE]") return;
      const chunk = JSON.parse(data);
      if (chunk.error) throw new Error("RESPONSE_FAILED");
      const choice = chunk.choices?.[0];
      // 推論過程の delta.reasoning は画面にも記事の NDJSON にも混ぜない。
      const delta = choice?.delta?.content;
      if (typeof delta === "string") text += delta;
      if (choice?.finish_reason) finished = choice.finish_reason === "stop";
    },
  });
  const decoder = new TextDecoder();
  for await (const chunk of body) {
    if (stream.aborted) break;
    const offset = text.length;
    parser.feed(decoder.decode(chunk, { stream: true }));
    if (text.length > 48_000) throw new Error("RESPONSE_FAILED");
    if (text.length > offset) await stream.writeSSE({ event: "delta", data: text.slice(offset) });
  }
  if (!finished || !text.trim()) throw new Error("RESPONSE_FAILED");
  return text;
}
