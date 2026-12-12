import { createHash, randomBytes } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";

export function randomToken() {
  return randomBytes(32).toString("base64url");
}

export function pkceChallenge(verifier: string) {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function localOrigin(host: string | undefined, port: number) {
  if (host === `127.0.0.1:${port}` || host === `localhost:${port}`) return `http://${host}`;
}

export function matchesOrigin(
  { host, origin }: Pick<IncomingHttpHeaders, "host" | "origin">,
  method: string | undefined,
  expected: URL,
) {
  return (
    host === expected.host && (origin === undefined ? method === "GET" : origin === expected.origin)
  );
}
