import type { RouteMeta, RouteRecordRaw } from "vue-router";

declare module "vue-router" {
  interface RouteMeta {
    access: "guest" | "authenticated" | "public";
  }
}

type AppRoute = RouteRecordRaw & { meta: RouteMeta; children?: AppRoute[] };

const chat = () => import("../views/ChatView.vue");

export const routes: AppRoute[] = [
  { path: "/login", name: "login", component: chat, meta: { access: "guest" } },
  { path: "/", name: "chat", component: chat, meta: { access: "authenticated" } },
  {
    path: "/:pathMatch(.*)*",
    component: () => import("../views/NotFoundView.vue"),
    meta: { access: "public" },
  },
];
