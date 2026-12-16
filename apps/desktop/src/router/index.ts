import { createRouter, createWebHistory } from "vue-router";
import { session, sessionReady } from "../lib/session";
import { installAccessGuard } from "./access";
import { routes } from "./routes";

export const router = createRouter({ history: createWebHistory(), routes });
installAccessGuard(router, sessionReady, () => session.value.connected);
