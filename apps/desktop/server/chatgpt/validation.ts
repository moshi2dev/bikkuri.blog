import { ERROR_CODES } from "../../src/lib/errors.ts";

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const tauriOrigins = new Set([
  "http://tauri.localhost",
  "https://tauri.localhost",
  "tauri://localhost",
]);

export function isTauriOrigin(origin: string | undefined) {
  return origin !== undefined && tauriOrigins.has(origin);
}

export function isAllowedOrigin(
  hostHeader: string | undefined,
  origin: string | undefined,
  method: string | undefined,
  port: number,
) {
  const host = `127.0.0.1:${port}`;
  if (hostHeader !== host) return false;
  if (origin === undefined) return method === "GET";
  return origin === `http://${host}` || isTauriOrigin(origin);
}

export function validateChatMessages(
  value: unknown,
): { ok: true; messages: ChatMessage[] } | { ok: false; error: string } {
  if (!Array.isArray(value)) return { ok: false, error: ERROR_CODES.MESSAGE_COUNT_INVALID };
  if (value.length === 0) return { ok: false, error: ERROR_CODES.MESSAGE_COUNT_INVALID };
  if (value.length > 40) return { ok: false, error: ERROR_CODES.MESSAGE_COUNT_INVALID };

  const messages = value.map((item): ChatMessage | null => {
    if (
      typeof item !== "object" ||
      item === null ||
      (item.role !== "user" && item.role !== "assistant") ||
      typeof item.content !== "string" ||
      !item.content.trim() ||
      item.content.length > (item.role === "user" ? 12_000 : 48_000)
    ) {
      return null;
    }
    return { role: item.role, content: item.content };
  });
  if (messages.some((message) => message === null)) {
    return { ok: false, error: ERROR_CODES.INVALID_MESSAGE };
  }
  const validMessages = messages.filter((message): message is ChatMessage => message !== null);
  if (validMessages.reduce((total, message) => total + message.content.length, 0) > 48_000) {
    return { ok: false, error: ERROR_CODES.CONVERSATION_TOO_LONG };
  }
  if (validMessages.at(-1)?.role !== "user") {
    return { ok: false, error: ERROR_CODES.INVALID_MESSAGE };
  }
  return { ok: true, messages: validMessages };
}
