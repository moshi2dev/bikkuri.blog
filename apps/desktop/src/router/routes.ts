import type { RouteRecordRaw } from "vue-router";

type AppRoute = RouteRecordRaw & {
  meta: { access: "guest" | "authenticated" | "public" };
};

const home = () => import("../views/HomeView.vue");

export const routes: AppRoute[] = [
  { path: "/", name: "top", component: home, meta: { access: "guest" } },
  { path: "/home", name: "home", component: home, meta: { access: "authenticated" } },
  {
    path: "/:pathMatch(.*)*",
    component: () => import("../views/NotFoundView.vue"),
    meta: { access: "public" },
  },
];
