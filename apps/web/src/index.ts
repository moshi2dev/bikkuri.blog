import { Hono } from "hono";
import { ai } from "./ai";
import { auth } from "./auth";
import type { WebEnv } from "./env";
import { osu } from "./osu";

const app = new Hono<WebEnv>();

app.use("*", async (c, next) => {
  if (c.req.method === "POST") {
    if (!c.env.APP_ORIGIN || c.req.header("Origin") !== c.env.APP_ORIGIN) return c.body(null, 403);
    if (c.req.header("Content-Type")?.split(";")[0] !== "application/json")
      return c.body(null, 415);
  }
  await next();
  // ASSETS.fetch() が返した HTML にも適用するため、応答が確定してから設定する。
  if (!c.req.path.startsWith("/assets/")) c.header("Cache-Control", "no-store");
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Frame-Options", "DENY");
});

app.route("/", auth);
app.route("/", ai);
app.route("/", osu);

app.all("/api/*", (c) => c.notFound());
app.all("/auth/*", (c) => c.notFound());
app.get("*", (c) => c.env.ASSETS.fetch(c.req.raw));
app.onError((_, c) => c.json({ error: "REQUEST_FAILED" }, 500));

export default app;
