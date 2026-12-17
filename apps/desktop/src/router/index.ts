import type { App } from "vue";
import { createRouter, createWebHistory } from "vue-router";
import { session, sessionReady } from "../lib/session";
import { installAccessGuard } from "./access";
import { routes } from "./routes";

export function installRouter(app: App) {
  const router = createRouter({ history: createWebHistory(), routes });
  app.onUnmount(installAccessGuard(router, sessionReady, () => session.value.connected));
  app.use(router);
}
