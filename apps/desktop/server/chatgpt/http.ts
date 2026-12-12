import type { IncomingMessage, ServerResponse } from "node:http";

export function respondJson(response: ServerResponse, status: number, data: unknown) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(data));
}

export function respondError(response: ServerResponse, status: number, message: string) {
  respondJson(response, status, { error: message });
}

export async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    if (chunks.reduce((size, part) => size + part.length, buffer.length) > 256_000) {
      throw new Error("Request body is too large.");
    }
    chunks.push(buffer);
  }
  const value: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Invalid request body.");
  }
  return value as Record<string, unknown>;
}

export function redirectHome(response: ServerResponse, message?: string, returnToDesktop = false) {
  if (returnToDesktop) {
    const target = new URL("bikkuri://auth/callback");
    if (message) target.searchParams.set("chatgpt", message);
    response.writeHead(303, {
      location: target.toString(),
      "cache-control": "no-store",
    });
    response.end();
    return;
  }

  const target = new URL("/", "http://127.0.0.1");
  if (message) target.searchParams.set("chatgpt", message);
  response.writeHead(303, {
    location: `${target.pathname}${target.search}`,
    "cache-control": "no-store",
  });
  response.end();
}
