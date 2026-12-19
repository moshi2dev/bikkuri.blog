import type { RouteMeta, RouteRecordRaw } from "vue-router";

declare module "vue-router" {
  interface RouteMeta {
    access: "guest" | "authenticated" | "public";
  }
}

type AppRoute = RouteRecordRaw & { meta: RouteMeta; children?: AppRoute[] };

export const routes: AppRoute[] = [
  {
    path: "/login",
    name: "login",
    component: () => import("../views/LoginView.vue"),
    meta: { access: "guest" },
  },
  {
    path: "/",
    name: "articles",
    component: () => import("../views/ArticlesView.vue"),
    meta: { access: "authenticated" },
  },
  {
    path: "/download",
    name: "download",
    component: () => import("../views/DownloadView.vue"),
    meta: { access: "public" },
  },
  {
    path: "/write",
    name: "write-article",
    component: () => import("../views/WriteArticleView.vue"),
    meta: { access: "authenticated" },
  },
  {
    path: "/published/:address",
    name: "article-published",
    component: () => import("../views/ArticlePublishedView.vue"),
    props: (route) => ({
      address: route.params.address,
      relay: typeof route.query.relay === "string" ? route.query.relay : undefined,
      title: typeof route.query.title === "string" ? route.query.title : undefined,
    }),
    meta: { access: "authenticated" },
  },
  {
    path: "/articles/:address",
    name: "article",
    component: () => import("../views/ArticleView.vue"),
    props: (route) => ({
      address: route.params.address,
      relay: typeof route.query.relay === "string" ? route.query.relay : undefined,
    }),
    meta: { access: "authenticated" },
  },
  {
    path: "/settings",
    name: "settings",
    component: () => import("../views/SettingsView.vue"),
    meta: { access: "authenticated" },
  },
  {
    path: "/:pathMatch(.*)*",
    component: () => import("../views/NotFoundView.vue"),
    meta: { access: "public" },
  },
];
