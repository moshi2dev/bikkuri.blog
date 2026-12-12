import type { IncomingHttpHeaders } from "node:http";
import { matchesOrigin } from "./security";

export function readTailnetOrigin(value: string | undefined) {
  if (!value || !URL.canParse(value)) return;
  const url = new URL(value);
  if (
    url.protocol === "https:" &&
    url.hostname.endsWith(".ts.net") &&
    url.href === `${url.origin}/`
  ) {
    return url;
  }
}

export function matchesTailnet(
  headers: IncomingHttpHeaders,
  method: string | undefined,
  origin: URL | undefined,
) {
  return Boolean(
    origin && headers["x-forwarded-proto"] === "https" && matchesOrigin(headers, method, origin),
  );
}
