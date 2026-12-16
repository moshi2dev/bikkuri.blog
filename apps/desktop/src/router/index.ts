import { createRouter, createWebHistory } from "vue-router";
import { session, sessionReady } from "../lib/session";
import { routes } from "./routes";

export const router = createRouter({ history: createWebHistory(), routes });

router.beforeEach(async ({ meta }) => {
  if (meta.access === "public") return;
  await sessionReady;
  if (meta.access === "authenticated" && !session.value.connected)
    return { name: "top", replace: true };
  if (meta.access === "guest" && session.value.connected) return { name: "home", replace: true };
});
