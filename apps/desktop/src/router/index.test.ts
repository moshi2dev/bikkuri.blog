import { expect, test, vi } from "vite-plus/test";
import { session, signedOut } from "../lib/session";
import { router } from "./index";

vi.mock("vue-router", async (load) => {
  const vueRouter = await load<typeof import("vue-router")>();
  return { ...vueRouter, createWebHistory: vueRouter.createMemoryHistory };
});
vi.mock("../views/HomeView.vue", () => ({ default: {} }));
vi.mock("../views/NotFoundView.vue", () => ({ default: {} }));

test("直リンクとログイン状態の変化に同じアクセス条件を適用する", async () => {
  const current = () => router.currentRoute.value.matched[0];
  const top = router.resolve("/").matched[0];
  const home = router.resolve("/home").matched[0];

  await router.push("/home");
  expect(current()).toBe(top);
  session.value = { ...signedOut, connected: true };
  await vi.waitFor(() => expect(current()).toBe(home));
  await router.push("/missing");
  expect(current()).toBe(router.resolve("/missing").matched[0]);
  await router.push("/");
  expect(current()).toBe(home);
  session.value = signedOut;
  await vi.waitFor(() => expect(current()).toBe(top));
});
