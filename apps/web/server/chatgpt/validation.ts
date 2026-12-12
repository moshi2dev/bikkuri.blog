import { matchesOrigin } from "../auth/security";

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export function localOrigin(host: string | undefined, port: number) {
  if (host === `127.0.0.1:${port}` || host === `localhost:${port}`) return `http://${host}`;
}

export function isAllowedOrigin(
  hostHeader: string | undefined,
  origin: string | undefined,
  method: string | undefined,
  port: number,
) {
  const expected = localOrigin(hostHeader, port);
  return expected ? matchesOrigin({ host: hostHeader, origin }, method, new URL(expected)) : false;
}

export function validateChatMessages(
  value: unknown,
): { ok: true; messages: ChatMessage[] } | { ok: false; error: string } {
  if (!Array.isArray(value) || value.length === 0 || value.length > 40) {
    return { ok: false, error: "Send between 1 and 40 messages." };
  }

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
    return { ok: false, error: "Each message must have a role and valid text length." };
  }
  const validMessages = messages.filter((message): message is ChatMessage => message !== null);
  if (validMessages.reduce((total, message) => total + message.content.length, 0) > 48_000) {
    return { ok: false, error: "The conversation is too long. Start a new conversation." };
  }
  if (validMessages.at(-1)?.role !== "user") {
    return { ok: false, error: "The latest message must be from the user." };
  }
  return { ok: true, messages: validMessages };
}
