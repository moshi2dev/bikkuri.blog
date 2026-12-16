import type { RouteMeta, RouteRecordRaw } from "vue-router";

declare module "vue-router" {
  interface RouteMeta {
    access: "guest" | "authenticated" | "public";
  }
}

type AppRoute = RouteRecordRaw & { meta: RouteMeta; children?: AppRoute[] };

const home = () => import("../views/HomeView.vue");

export const routes: AppRoute[] = [
  { path: "/login", name: "login", component: home, meta: { access: "guest" } },
  { path: "/", name: "home", component: home, meta: { access: "authenticated" } },
  {
    path: "/:pathMatch(.*)*",
    component: () => import("../views/NotFoundView.vue"),
    meta: { access: "public" },
  },
];
