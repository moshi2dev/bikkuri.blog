type WebSearch = "off" | "optional" | "required";
type Message = { role: "user" | "assistant"; content: string };

export interface Citation {
  startIndex: number;
  endIndex: number;
  url: string;
  title: string;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function citation(annotation: unknown): Citation | undefined {
  if (
    !record(annotation) ||
    annotation.type !== "url_citation" ||
    typeof annotation.start_index !== "number" ||
    typeof annotation.end_index !== "number" ||
    typeof annotation.url !== "string" ||
    typeof annotation.title !== "string" ||
    !URL.canParse(annotation.url)
  )
    return;
  const url = new URL(annotation.url);
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password)
    return;
  return {
    startIndex: annotation.start_index,
    endIndex: annotation.end_index,
    url: annotation.url,
    title: annotation.title,
  };
}

export async function fetchModels(resource: string, token: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(15_000);
  const response = await fetch(`${resource}/models`, {
    headers: { authorization: `Bearer ${token}` },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw new Error("ChatGPT model list failed");
  const data: unknown = await response.json();
  if (!record(data) || !Array.isArray(data.models)) throw new Error("Invalid ChatGPT model list");
  return data.models.flatMap((model: unknown) =>
    record(model) &&
    model.visibility === "list" &&
    typeof model.slug === "string" &&
    typeof model.display_name === "string"
      ? [{ slug: model.slug, displayName: model.display_name }]
      : [],
  );
}

export function responsePayload(model: string, messages: Message[], webSearch: WebSearch) {
  return {
    model,
    input: messages.map(({ role, content }) => ({ role, content })),
    ...(webSearch === "off" ? {} : { tools: [{ type: "web_search" }] }),
    ...(webSearch === "required" ? { tool_choice: "required" } : {}),
    store: false,
    stream: true,
  };
}

export async function openResponsesStream(
  resource: string,
  token: string,
  model: string,
  messages: Message[],
  webSearch: WebSearch,
  signal?: AbortSignal,
) {
  const timeout = AbortSignal.timeout(120_000);
  const response = await fetch(`${resource}/responses`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(responsePayload(model, messages, webSearch)),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok || !response.body) throw new Error("ChatGPT request failed");
  return response.body;
}

export async function readChatGptStream(
  stream: ReadableStream<Uint8Array>,
  onDelta?: (text: string) => void,
) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  const citations: Citation[] = [];
  let buffer = "";
  let text = "";
  let completed = false;
  let webSearchCompleted = false;

  function consumeLine(line: string) {
    if (!line.startsWith("data:")) return;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") return;
    const event: unknown = JSON.parse(data);
    if (!record(event)) return;
    if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
      text += event.delta;
      onDelta?.(event.delta);
    } else if (event.type === "response.output_text.annotation.added") {
      const item = citation(event.annotation);
      if (item) citations.push(item);
    } else if (event.type === "response.web_search_call.completed") {
      webSearchCompleted = true;
    } else if (event.type === "response.completed") {
      completed = true;
    } else if (
      event.type === "response.failed" ||
      event.type === "response.incomplete" ||
      event.type === "error"
    ) {
      throw new Error("ChatGPT response failed");
    }
  }

  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      lines.forEach(consumeLine);
      if (done) break;
    }
    if (buffer) consumeLine(buffer);
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  if (!completed) throw new Error("ChatGPT response ended before completion");
  return { text, citations, webSearchCompleted };
}
