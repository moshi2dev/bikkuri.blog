import type { IncomingMessage, ServerResponse } from "node:http";
import { expect, test } from "vite-plus/test";
import { chatgptLocalApi } from "./plugin.ts";
import { redirectHome } from "./http.ts";
import { createResponsePayload, readResponseStream } from "./responses.ts";
import { createSingleFlight } from "./single-flight.ts";
import { isAllowedOrigin, validateChatMessages } from "./validation.ts";

test("allows requests only from the bound loopback origin", () => {
  expect(isAllowedOrigin("127.0.0.1:4173", "http://127.0.0.1:4173", "POST", 4173)).toBe(true);
  expect(isAllowedOrigin("localhost:4173", "http://localhost:4173", "POST", 4173)).toBe(false);
  expect(isAllowedOrigin("127.0.0.1:4173", "http://evil.example", "POST", 4173)).toBe(false);
  expect(isAllowedOrigin("127.0.0.1:4173", undefined, "GET", 4173)).toBe(true);
  expect(isAllowedOrigin("127.0.0.1:4173", undefined, "POST", 4173)).toBe(false);
});

test("returns desktop sign-in callbacks to the app deep link", () => {
  const captured: { headers?: Record<string, string> } = {};
  const response = {
    writeHead: (_status: number, headers: Record<string, string>) => {
      captured.headers = headers;
    },
    end: () => undefined,
  } as unknown as ServerResponse;

  redirectHome(response, "connected", true);

  expect(captured.headers?.location).toBe("bikkuri://auth/callback?chatgpt=connected");
  expect(captured.headers?.["cache-control"]).toBe("no-store");
});

test("accepts bounded user and assistant conversation history", () => {
  const result = validateChatMessages([
    { role: "user", content: "こんにちは" },
    { role: "assistant", content: "こんにちは。" },
    { role: "user", content: "続けて" },
  ]);

  expect(result).toEqual({
    ok: true,
    messages: [
      { role: "user", content: "こんにちは" },
      { role: "assistant", content: "こんにちは。" },
      { role: "user", content: "続けて" },
    ],
  });
});

test("rejects invalid, oversized, and non-user-final conversation payloads", () => {
  expect(validateChatMessages(null).ok).toBe(false);
  expect(validateChatMessages([]).ok).toBe(false);
  expect(validateChatMessages([{ role: "system", content: "hidden instruction" }]).ok).toBe(false);
  expect(validateChatMessages([{ role: "user", content: " " }]).ok).toBe(false);
  expect(validateChatMessages([{ role: "assistant", content: "answer" }]).ok).toBe(false);
  expect(validateChatMessages([{ role: "user", content: "x".repeat(12_001) }]).ok).toBe(false);
  expect(
    validateChatMessages([
      { role: "assistant", content: "x".repeat(36_001) },
      { role: "user", content: "y".repeat(12_000) },
    ]).ok,
  ).toBe(false);
  expect(
    validateChatMessages(Array.from({ length: 41 }, () => ({ role: "user", content: "x" }))).ok,
  ).toBe(false);
});

test("shares one in-flight token refresh and permits a later refresh", async () => {
  const runSingleFlight = createSingleFlight<string>();
  const deferred: { resolve?: (value: string) => void } = {};
  const operation = () =>
    new Promise<string>((resolve) => {
      deferred.resolve = resolve;
    });
  const state = { calls: 0 };
  const run = () =>
    runSingleFlight(() => {
      state.calls += 1;
      return operation();
    });

  const first = run();
  const second = run();
  expect(state.calls).toBe(1);
  deferred.resolve?.("refreshed");
  expect(await Promise.all([first, second])).toEqual(["refreshed", "refreshed"]);
  expect(await runSingleFlight(async () => "next refresh")).toBe("next refresh");
});

test("registers the local API middleware with the preview server", async () => {
  type Middleware = (
    request: IncomingMessage,
    response: ServerResponse,
    next: (error?: Error) => void,
  ) => Promise<void>;
  const middleware: Middleware[] = [];
  const plugin = chatgptLocalApi();
  const hook = plugin.configurePreviewServer;
  const configurePreview = typeof hook === "function" ? hook : hook?.handler;
  await configurePreview?.call(
    {} as never,
    {
      middlewares: {
        use: (handler: Middleware) => middleware.push(handler),
      },
      httpServer: { address: () => ({ port: 4173 }) },
      config: { preview: { port: 4173 } },
    } as never,
  );
  const captured: { status?: number; body?: string } = {};
  const request = {
    url: "/api/chatgpt/unknown",
    method: "GET",
    headers: { host: "127.0.0.1:4173", origin: "http://127.0.0.1:4173" },
  } as IncomingMessage;
  const response = {
    writeHead: (status: number) => {
      captured.status = status;
    },
    end: (body?: string) => {
      captured.body = body;
    },
  } as ServerResponse;
  await middleware[0](request, response, () => {
    throw new Error("The API middleware should handle this request.");
  });

  expect(captured.status).toBe(404);
  expect(captured.body).toBe(JSON.stringify({ error: "Unknown ChatGPT operation." }));
});

test("parses split UTF-8 response events and requires completion", async () => {
  const encoder = new TextEncoder();
  const response = [
    'data: {"type":"response.output_text.delta","delta":"びっくり 🌏"}\n',
    'data: {"type":"response.output_text.annotation.added","annotation":{"type":"url_citation","start_index":0,"end_index":3,"url":"https://example.com","title":"Example"}}\n',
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

  expect(await readResponseStream(stream)).toEqual({
    text: "びっくり 🌏",
    citations: [
      {
        startIndex: 0,
        endIndex: 3,
        url: "https://example.com",
        title: "Example",
      },
    ],
  });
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
  await expect(readResponseStream(failedStream)).rejects.toThrow("failed");
});

test("enables optional web search in Responses API requests", () => {
  const messages = [{ role: "user" as const, content: "mimifuwacc について教えて" }];

  expect(createResponsePayload("example-model", messages, true)).toEqual({
    model: "example-model",
    input: messages,
    tools: [{ type: "web_search" }],
    store: false,
    stream: true,
  });
  expect(createResponsePayload("example-model", messages, false)).not.toHaveProperty("tools");
});
