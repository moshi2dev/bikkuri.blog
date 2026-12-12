import type { IncomingMessage, ServerResponse } from "node:http";
import { ERROR_CODES } from "../../src/lib/errors.ts";

export class RequestError extends Error {
  readonly status: number;

  constructor(code: string, status: number) {
    super(code);
    this.status = status;
  }
}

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
  let totalBytes = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    // chunk ごとの合計サイズを増分で追跡し、細切れの body でも再計算を繰り返さない。
    totalBytes += buffer.length;
    if (totalBytes > 256_000) throw new RequestError(ERROR_CODES.INVALID_REQUEST, 413);
    chunks.push(buffer);
  }
  const value: unknown = (() => {
    try {
      return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
    } catch {
      throw new RequestError(ERROR_CODES.INVALID_REQUEST, 400);
    }
  })();
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new RequestError(ERROR_CODES.INVALID_REQUEST, 400);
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
