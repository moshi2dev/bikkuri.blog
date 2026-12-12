import { createHash } from "node:crypto";
import { chmod, open } from "node:fs/promises";
import type { IncomingHttpHeaders } from "node:http";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { isOsuProfile, type OsuProfile } from "../../shared/auth/osu-profile";
import { randomToken } from "../auth/security";
import { configDirectory, ensurePrivateDirectory } from "../auth/storage";
import type { OsuConfig } from "./oauth";

export const sessionAge = 30 * 24 * 60 * 60;
export const sessionCookie = "bikkuri_osu_session";

export function cookieValue(headers: IncomingHttpHeaders, name: string) {
  const prefix = `${name}=`;
  return (
    (headers.cookie ?? "")
      .split(";")
      .map((pair) => pair.trim())
      .find((pair) => pair.startsWith(prefix))
      ?.slice(prefix.length) ?? ""
  );
}

export function osuSessions(
  config: OsuConfig,
  path = join(configDirectory, "osu-sessions.sqlite"),
) {
  return createOsuSessions(path, `${config.clientId}\0${config.redirectUri.origin}`);
}

export function createOsuSessions(path: string, scope: string, now = Date.now) {
  let ready: Promise<void> | undefined;

  function digest(token: string) {
    return createHash("sha256").update(`${scope}\0${token}`).digest("hex");
  }

  async function useDatabase<T>(query: (database: DatabaseSync) => T) {
    ready ??= (async () => {
      await ensurePrivateDirectory(dirname(path));
      const file = await open(path, "a", 0o600);
      await file.close();
      await chmod(path, 0o600);
    })().catch((error: unknown) => {
      ready = undefined;
      throw error;
    });
    await ready;
    const database = new DatabaseSync(path);
    try {
      database.exec(`
        PRAGMA busy_timeout = 3000;
        CREATE TABLE IF NOT EXISTS osu_sessions (
          token_hash TEXT PRIMARY KEY,
          user_id INTEGER NOT NULL,
          username TEXT NOT NULL,
          expires_at INTEGER NOT NULL
        ) STRICT;
      `);
      return query(database);
    } finally {
      database.close();
    }
  }

  return {
    async read(token: string) {
      if (!token) return null;
      const row = await useDatabase((db) =>
        db
          .prepare(
            "SELECT user_id AS id, username FROM osu_sessions WHERE token_hash = ? AND expires_at > ?",
          )
          .get(digest(token), now()),
      );
      return isOsuProfile(row) ? { id: row.id, username: row.username } : null;
    },
    async rotate(previous: string, profile: OsuProfile) {
      const token = randomToken();
      const time = now();
      await useDatabase((db) => {
        db.exec("BEGIN IMMEDIATE");
        try {
          db.prepare("DELETE FROM osu_sessions WHERE expires_at <= ? OR token_hash = ?").run(
            time,
            digest(previous),
          );
          db.prepare("INSERT INTO osu_sessions VALUES (?, ?, ?, ?)").run(
            digest(token),
            profile.id,
            profile.username,
            time + sessionAge * 1000,
          );
          db.exec("COMMIT");
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      });
      return token;
    },
    async revoke(token: string) {
      if (!token) return;
      await useDatabase((db) =>
        db.prepare("DELETE FROM osu_sessions WHERE token_hash = ?").run(digest(token)),
      );
    },
  };
}
