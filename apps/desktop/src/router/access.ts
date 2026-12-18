import { watch } from "vue";
import type { Router, RouteMeta } from "vue-router";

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
  const removeGuard = router.beforeEach(async ({ meta }) => {
    if (meta.access !== "public") await ready;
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
