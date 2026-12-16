import { createRouter, createWebHistory } from "vue-router";
import { session, sessionReady } from "../lib/session";

const home = () => import("../views/HomeView.vue");

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", name: "top", component: home, meta: { guestOnly: true } },
    { path: "/home", name: "home", component: home, meta: { requiresAuth: true } },
    {
      path: "/:pathMatch(.*)*",
      component: () => import("../views/NotFoundView.vue"),
    },
  ],
});

router.beforeEach(async ({ meta }) => {
  if (!meta.requiresAuth && !meta.guestOnly) return;
  await sessionReady;
  if (meta.requiresAuth && !session.value.connected) return { name: "top", replace: true };
  if (meta.guestOnly && session.value.connected) return { name: "home", replace: true };
});
