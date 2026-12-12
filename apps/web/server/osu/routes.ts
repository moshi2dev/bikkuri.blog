import type { IncomingHttpHeaders } from "node:http";
import { join } from "node:path";
import { matchesOrigin, randomToken } from "../auth/security";
import { configDirectory } from "../auth/storage";
import { matchesTailnet } from "../auth/tailnet";
import { authPath, authorizationUrl, getOsuProfile, type OsuConfig } from "./oauth";
import { createOsuSessions, sessionAge } from "./sessions";

const stateCookie = "bikkuri_osu_state";
const sessionCookie = "bikkuri_osu_session";
const stateAge = 10 * 60;
const maxEntries = 512;

function cookieValue(headers: IncomingHttpHeaders, name: string) {
  const prefix = `${name}=`;
  return (headers.cookie ?? "")
    .split(";")
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(prefix))
    ?.slice(prefix.length);
}

function pendingStates() {
  const entries = new Map<string, { value: string; expires: number }>();
  return {
    set(key: string, value: string) {
      const now = Date.now();
      for (const [id, entry] of entries) if (entry.expires <= now) entries.delete(id);
      if (entries.size >= maxEntries) {
        const oldest = entries.keys().next();
        if (!oldest.done) entries.delete(oldest.value);
      }
      entries.set(key, { value, expires: now + stateAge * 1000 });
    },
    get(key: string) {
      const entry = entries.get(key);
      if (entry && entry.expires > Date.now()) return entry.value;
      entries.delete(key);
    },
    delete: (key: string) => entries.delete(key),
  };
}

export function createOsuRoutes(
  config: OsuConfig | undefined,
  request = fetch,
  sessionPath = join(configDirectory, "osu-sessions.sqlite"),
) {
  const states = pendingStates();
  const sessions =
    config && createOsuSessions(sessionPath, `${config.clientId}\0${config.redirectUri.origin}`);

  function cookie(name: string, value: string, age: number) {
    const secure = config?.redirectUri.protocol === "https:" ? "; Secure" : "";
    return `${name}=${value}; Max-Age=${age}; Path=${authPath}; HttpOnly; SameSite=Lax${secure}`;
  }

  return async (method: string | undefined, url: URL, headers: IncomingHttpHeaders) => {
    const responseHeaders = new Headers({
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    });
    const json = (status: number, data: unknown) =>
      Response.json(data, { status, headers: responseHeaders });
    const home = (result?: string) => {
      responseHeaders.set("Location", result ? `/?osu=${result}` : "/");
      return new Response(null, { status: 303, headers: responseHeaders });
    };

    const sessionId = cookieValue(headers, sessionCookie) ?? "";
    const stateId = cookieValue(headers, stateCookie) ?? "";
    const operation = url.pathname.slice(authPath.length);
    if (!config || !sessions)
      return operation === "/session" && method === "GET"
        ? json(200, { profile: null })
        : json(503, { error: "not_configured" });
    const allowed =
      config.redirectUri.protocol === "https:"
        ? matchesTailnet(headers, method, config.redirectUri)
        : headers["x-forwarded-proto"] === undefined &&
          matchesOrigin(headers, method, config.redirectUri);
    if (!allowed) {
      return json(403, { error: "invalid_origin" });
    }

    if (operation === "/session" && method === "GET") {
      return json(200, { profile: await sessions.read(sessionId), available: true });
    }
    if (operation === "/sign-out" && method === "POST") {
      await sessions.revoke(sessionId);
      states.delete(stateId);
      responseHeaders.append("Set-Cookie", cookie(sessionCookie, "", 0));
      responseHeaders.append("Set-Cookie", cookie(stateCookie, "", 0));
      return json(200, { profile: null });
    }
    if (operation === "/sign-in" && method === "POST") {
      states.delete(stateId);
      const state = randomToken();
      const verifier = randomToken();
      states.set(state, verifier);
      responseHeaders.append("Set-Cookie", cookie(stateCookie, state, stateAge));
      return json(200, { authorizationUrl: authorizationUrl(config, state, verifier) });
    }
    if (operation === "/callback" && method === "GET") {
      const verifier = url.searchParams.get("state") === stateId ? states.get(stateId) : undefined;
      if (!verifier) return home("invalid_state");
      states.delete(stateId);
      responseHeaders.append("Set-Cookie", cookie(stateCookie, "", 0));
      if (url.searchParams.get("error") === "access_denied") return home("denied");
      const code = url.searchParams.get("code");
      if (!code) return home("failed");
      try {
        const profile = await getOsuProfile(config, code, verifier, request);
        const id = await sessions.rotate(sessionId, profile);
        responseHeaders.append("Set-Cookie", cookie(sessionCookie, id, sessionAge));
        return home();
      } catch {
        return home("failed");
      }
    }
    return json(404, { error: "not_found" });
  };
}
