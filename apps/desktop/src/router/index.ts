import type { App } from "vue";
import { createRouter, createWebHistory } from "vue-router";
import { session, sessionReady } from "../lib/session";
import { installAccessGuard } from "./access";
import { routes } from "./routes";

export function installRouter(app: App) {
  const router = createRouter({
    history: createWebHistory(),
    routes,
    scrollBehavior(to, _from, savedPosition) {
      if (savedPosition) return savedPosition;
      if (to.name === "articles" && to.hash === "#article-list-title") return { el: to.hash };
      return { top: 0 };
    },
  });
  app.onUnmount(installAccessGuard(router, sessionReady, () => session.value.connected));
  app.use(router);
}
