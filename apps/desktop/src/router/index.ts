import { watch } from "vue";
import { createRouter, createWebHistory, type RouteMeta } from "vue-router";
import { session, sessionReady } from "../lib/session";
import { routes } from "./routes";

export const router = createRouter({ history: createWebHistory(), routes });

function checkAccess({ access }: RouteMeta) {
  switch (access) {
    case "public":
      return true;
    case "guest":
      return !session.value.connected || { name: "chat", replace: true };
    case "authenticated":
      return session.value.connected || { name: "login", replace: true };
    default:
      return false;
  }
}

router.beforeEach(async ({ meta }) => {
  await sessionReady;
  return checkAccess(meta);
});

watch(
  () => session.value.connected,
  () => {
    const redirect = checkAccess(router.currentRoute.value.meta);
    if (typeof redirect === "object") void router.replace(redirect);
  },
);
