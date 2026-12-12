import { getUsableCredential } from "./credentials";
import { resource } from "./token";
import type { ChatMessage } from "./validation";

export async function listModels() {
  const credential = await getUsableCredential();
  const response = await fetch(`${resource}/models`, {
    headers: { authorization: `Bearer ${credential.accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await response.json().catch(() => null)) as { models?: unknown[] } | null;
  if (!response.ok || !Array.isArray(data?.models)) {
    throw new Error(`Could not load ChatGPT models (${response.status}).`);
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
  onDelta?: (text: string) => void,
) {
  const state = { buffer: "", result: "", completed: false };
  const decoder = new TextDecoder();
  const reader = stream.getReader();
  const consumeLine = (line: string) => {
    if (!line.startsWith("data: ")) return;
    const rawEvent = line.slice(6).trim();
    if (!rawEvent || rawEvent === "[DONE]") return;
    const event = (() => {
      try {
        return JSON.parse(rawEvent) as {
          type?: string;
          delta?: string;
          response?: { error?: { code?: string; message?: string } };
        };
      } catch {
        return null;
      }
    })();
    if (!event) return;
    if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
      state.result += event.delta;
      onDelta?.(event.delta);
    }
    if (event.type === "response.completed") state.completed = true;
    if (
      event.type === "response.failed" ||
      event.type === "response.incomplete" ||
      event.type === "error"
    ) {
      throw new Error(event.response?.error?.message ?? "ChatGPT could not complete the response.");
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
  if (!state.completed) throw new Error("The ChatGPT response ended before completion.");
  return state.result;
}

export async function runPrompt(
  model: string,
  messages: ChatMessage[],
  onDelta?: (text: string) => void,
  signal?: AbortSignal,
) {
  const credential = await getUsableCredential();
  const timeout = AbortSignal.timeout(120_000);
  const response = await fetch(`${resource}/responses`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${credential.accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: messages.map(({ role, content }) => ({ role, content })),
      store: false,
      stream: true,
    }),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok || !response.body) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`ChatGPT request failed (${response.status})${detail ? `: ${detail}` : ""}`);
  }

  return readResponseStream(response.body, onDelta);
}
