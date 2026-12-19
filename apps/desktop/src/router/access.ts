import { watch } from "vue";
import type { Router, RouteMeta } from "vue-router";
import { isWeb } from "../lib/platform";

function checkAccess({ access }: RouteMeta, connected: boolean) {
  switch (access) {
    case "public":
      return true;
    case "guest":
      return !connected || { name: "articles", replace: true };
    case "authenticated":
      return connected || { name: "login", replace: true };
    default:
      return false;
  }
}

export function installAccessGuard(router: Router, ready: Promise<void>, connected: () => boolean) {
  const removeGuard = router.beforeEach(async ({ meta, fullPath }) => {
    if (meta.access !== "public") await ready;
    if (isWeb && meta.access === "authenticated" && !connected())
      return { name: "login", query: { returnTo: fullPath }, replace: true };
    return checkAccess(meta, connected());
  });

  const stopWatching = watch(connected, (value) => {
    const result = checkAccess(router.currentRoute.value.meta, value);
    if (typeof result === "object") void router.replace(result);
  });

  return () => {
    stopWatching();
    removeGuard();
  };
}
