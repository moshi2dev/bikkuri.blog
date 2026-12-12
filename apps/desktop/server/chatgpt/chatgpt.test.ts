import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { expect, test } from "vite-plus/test";
import { chatgptLocalApi, createChatgptRequestHandler } from "./plugin.ts";
import { redirectHome } from "./http.ts";
import { createResponsePayload, readResponseStream } from "./responses.ts";
import { createSingleFlight } from "@bikkuri/chatgpt/single-flight";
import { isAllowedOrigin, validateChatMessages } from "./validation.ts";
import { ERROR_CODES } from "../../src/lib/errors.ts";

test("待ち受け中の loopback origin からのリクエストだけを許可する", () => {
  expect(isAllowedOrigin("127.0.0.1:4173", "http://127.0.0.1:4173", "POST", 4173)).toBe(true);
  expect(isAllowedOrigin("localhost:4173", "http://localhost:4173", "POST", 4173)).toBe(false);
  expect(isAllowedOrigin("127.0.0.1:4173", "http://evil.example", "POST", 4173)).toBe(false);
  expect(isAllowedOrigin("127.0.0.1:4173", undefined, "GET", 4173)).toBe(true);
  expect(isAllowedOrigin("127.0.0.1:4173", undefined, "POST", 4173)).toBe(false);
});

test("デスクトップのサインイン完了後にアプリの deep link へ戻す", () => {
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

test("上限内の user と assistant の会話履歴を受け付ける", () => {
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

test("不正な会話、上限超過、user で終わらない履歴を拒否する", () => {
  expect(validateChatMessages(null)).toEqual({
    ok: false,
    error: ERROR_CODES.MESSAGE_COUNT_INVALID,
  });
  expect(validateChatMessages([])).toEqual({
    ok: false,
    error: ERROR_CODES.MESSAGE_COUNT_INVALID,
  });
  expect(validateChatMessages([{ role: "system", content: "隠し指示" }])).toEqual({
    ok: false,
    error: ERROR_CODES.INVALID_MESSAGE,
  });
  expect(validateChatMessages([{ role: "user", content: " " }]).ok).toBe(false);
  expect(validateChatMessages([{ role: "assistant", content: "回答" }])).toEqual({
    ok: false,
    error: ERROR_CODES.INVALID_MESSAGE,
  });
  expect(validateChatMessages([{ role: "user", content: "x".repeat(12_001) }])).toEqual({
    ok: false,
    error: ERROR_CODES.INVALID_MESSAGE,
  });
  expect(
    validateChatMessages([
      { role: "assistant", content: "x".repeat(36_001) },
      { role: "user", content: "y".repeat(12_000) },
    ]),
  ).toEqual({ ok: false, error: ERROR_CODES.CONVERSATION_TOO_LONG });
  expect(
    validateChatMessages(Array.from({ length: 41 }, () => ({ role: "user", content: "x" }))),
  ).toEqual({ ok: false, error: ERROR_CODES.MESSAGE_COUNT_INVALID });
});

test("実行中の token refresh を共有し、完了後の再実行を許可する", async () => {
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
  deferred.resolve?.("更新済み");
  expect(await Promise.all([first, second])).toEqual(["更新済み", "更新済み"]);
  expect(await runSingleFlight(async () => "次の更新")).toBe("次の更新");
});

test("preview server に local API middleware を登録する", async () => {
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
  } as unknown as ServerResponse;
  await middleware[0](request, response, () => {
    throw new Error("API middleware should handle this request");
  });

  expect(captured.status).toBe(404);
  expect(captured.body).toBe(JSON.stringify({ error: "INVALID_REQUEST" }));
});

test("不正な JSON body を 400 で返す", async () => {
  const captured: { status?: number; body?: string } = {};
  const request = Object.assign(Readable.from(["{"]), {
    url: "/api/chatgpt/sign-in",
    method: "POST",
    headers: { host: "127.0.0.1:4173", origin: "http://127.0.0.1:4173" },
  }) as IncomingMessage;
  const response = {
    writeHead: (status: number) => {
      captured.status = status;
    },
    end: (body?: string) => {
      captured.body = body;
    },
  } as unknown as ServerResponse;

  await createChatgptRequestHandler(4173)(request, response);

  expect(captured.status).toBe(400);
  expect(captured.body).toBe(JSON.stringify({ error: "INVALID_REQUEST" }));
});

test("大きすぎる request body を 413 で返す", async () => {
  const captured: { status?: number } = {};
  const request = Object.assign(Readable.from(["x".repeat(256_001)]), {
    url: "/api/chatgpt/sign-in",
    method: "POST",
    headers: { host: "127.0.0.1:4173", origin: "http://127.0.0.1:4173" },
  }) as IncomingMessage;
  const response = {
    writeHead: (status: number) => {
      captured.status = status;
    },
    end: () => undefined,
  } as unknown as ServerResponse;

  await createChatgptRequestHandler(4173)(request, response);

  expect(captured.status).toBe(413);
});

test("不正な会話の API response では表示文ではなくエラーコードを返す", async () => {
  const captured: { status?: number; body?: string } = {};
  const request = Object.assign(
    Readable.from([JSON.stringify({ model: "example-model", messages: [] })]),
    {
      url: "/api/chatgpt/responses",
      method: "POST",
      headers: { host: "127.0.0.1:4173", origin: "http://127.0.0.1:4173" },
    },
  ) as IncomingMessage;
  const response = {
    writeHead: (status: number) => {
      captured.status = status;
    },
    end: (body?: string) => {
      captured.body = body;
    },
  } as unknown as ServerResponse;

  await createChatgptRequestHandler(4173)(request, response);

  expect(captured.status).toBe(400);
  expect(captured.body).toBe(JSON.stringify({ error: ERROR_CODES.MESSAGE_COUNT_INVALID }));
});

test("許可されていない origin の API request を拒否する", async () => {
  const captured: { status?: number } = {};
  const request = Object.assign(Readable.from([]), {
    url: "/api/chatgpt/session",
    method: "GET",
    headers: { host: "127.0.0.1:4173", origin: "https://example.com" },
  }) as IncomingMessage;
  const response = {
    writeHead: (status: number) => {
      captured.status = status;
    },
    end: () => undefined,
  } as unknown as ServerResponse;

  await createChatgptRequestHandler(4173)(request, response);

  expect(captured.status).toBe(403);
});

test("分割された UTF-8 response event を解析し、完了 event を要求する", async () => {
  const encoder = new TextEncoder();
  const response = [
    'data: {"type":"response.output_text.delta","delta":"びっくり 🌏"}\n',
    'data: {"type":"response.output_text.annotation.added","annotation":{"type":"url_citation","start_index":0,"end_index":3,"url":"https://example.com","title":"例"}}\n',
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
        title: "例",
      },
    ],
  });
  const failedStream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(
        encoder.encode(
          'data: {"type":"response.failed","response":{"error":{"message":"応答に失敗しました"}}}\n',
        ),
      );
      controller.close();
    },
  });
  await expect(readResponseStream(failedStream)).rejects.toThrow("RESPONSE_FAILED");
});

test("Responses API のリクエストで web search を任意に有効化する", () => {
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
