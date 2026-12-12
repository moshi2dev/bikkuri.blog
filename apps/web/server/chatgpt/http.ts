import type { ServerResponse } from "node:http";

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

export function redirectHome(response: ServerResponse, message?: string, origin?: string) {
  const target = new URL("/", origin ?? "http://127.0.0.1");
  if (message) target.searchParams.set("chatgpt", message);
  response.writeHead(303, {
    location: origin ? target.href : `${target.pathname}${target.search}`,
    "cache-control": "no-store",
  });
  response.end();
}
