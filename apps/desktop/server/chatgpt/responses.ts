import { getUsableCredential } from "./credentials.ts";
import { resource } from "./token.ts";
import type { ChatMessage } from "./validation.ts";

export type ResponseCitation = {
  startIndex: number;
  endIndex: number;
  url: string;
  title: string;
};

export type ChatResponse = { text: string; citations: ResponseCitation[] };

export async function listModels() {
  const credential = await getUsableCredential();
  const response = await fetch(`${resource}/models`, {
    headers: { authorization: `Bearer ${credential.accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await response.json().catch(() => null)) as { models?: unknown[] } | null;
  if (!response.ok || !Array.isArray(data?.models)) {
    throw new Error(`ChatGPT のモデルを取得できませんでした（${response.status}）。`);
  }
  return data.models.flatMap((item) => {
    if (typeof item !== "object" || item === null) return [];
    const model = item as { slug?: unknown; display_name?: unknown; visibility?: unknown };
    if (
      model.visibility !== "list" ||
      typeof model.slug !== "string" ||
      typeof model.display_name !== "string"
    ) {
      return [];
    }
    return [{ slug: model.slug, displayName: model.display_name }];
  });
}

export async function readResponseStream(
  stream: ReadableStream<Uint8Array>,
): Promise<ChatResponse> {
  const state: {
    buffer: string;
    result: string;
    completed: boolean;
    citations: ResponseCitation[];
  } = {
    buffer: "",
    result: "",
    completed: false,
    citations: [],
  };
  const decoder = new TextDecoder();
  const reader = stream.getReader();
  // ネットワーク chunk の境界で UTF-8 文字が分割されても、次の読み込みまでバイトを保持する。
  const consumeLine = (line: string) => {
    if (!line.startsWith("data: ")) return;
    const rawEvent = line.slice(6).trim();
    if (!rawEvent || rawEvent === "[DONE]") return;
    const event = (() => {
      try {
        return JSON.parse(rawEvent) as {
          type?: string;
          delta?: string;
          annotation?: {
            type?: string;
            start_index?: number;
            end_index?: number;
            url?: string;
            title?: string;
          };
          response?: { error?: { code?: string; message?: string } };
        };
      } catch {
        return null;
      }
    })();
    if (!event) return;
    if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
      state.result += event.delta;
    }
    if (event.type === "response.output_text.annotation.added") {
      const annotation = event.annotation;
      if (
        annotation?.type === "url_citation" &&
        typeof annotation.start_index === "number" &&
        typeof annotation.end_index === "number" &&
        typeof annotation.url === "string" &&
        typeof annotation.title === "string" &&
        (annotation.url.startsWith("https://") || annotation.url.startsWith("http://"))
      ) {
        state.citations.push({
          startIndex: annotation.start_index,
          endIndex: annotation.end_index,
          url: annotation.url,
          title: annotation.title,
        });
      }
    }
    if (event.type === "response.completed") state.completed = true;
    if (
      event.type === "response.failed" ||
      event.type === "response.incomplete" ||
      event.type === "error"
    ) {
      throw new Error(event.response?.error?.message ?? "ChatGPT が応答を完了できませんでした。");
    }
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      state.buffer += decoder.decode(value, { stream: !done });
      const lines = state.buffer.split("\n");
      state.buffer = lines.pop() ?? "";
      for (const line of lines) consumeLine(line);
      if (done) break;
    }
    if (state.buffer) consumeLine(state.buffer);
  } finally {
    reader.releaseLock();
  }
  if (!state.completed) throw new Error("ChatGPT の応答が完了する前に終了しました。");
  return { text: state.result, citations: state.citations };
}

export function createResponsePayload(model: string, messages: ChatMessage[], webSearch: boolean) {
  return {
    model,
    input: messages.map(({ role, content }) => ({ role, content })),
    ...(webSearch ? { tools: [{ type: "web_search" }] } : {}),
    store: false,
    stream: true,
  };
}

export async function runPrompt(model: string, messages: ChatMessage[], webSearch: boolean) {
  const credential = await getUsableCredential();
  const response = await fetch(`${resource}/responses`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${credential.accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(createResponsePayload(model, messages, webSearch)),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok || !response.body) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(
      `ChatGPT のリクエストに失敗しました（${response.status}）${detail ? `: ${detail}` : ""}`,
    );
  }

  return readResponseStream(response.body);
}
