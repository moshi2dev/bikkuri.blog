import { expect, test, vi } from "vite-plus/test";
import { session, signedOut } from "../lib/session";
import { router } from "./index";

vi.mock("vue-router", async (load) => {
  const vueRouter = await load<typeof import("vue-router")>();
  return { ...vueRouter, createWebHistory: vueRouter.createMemoryHistory };
});
vi.mock("../views/LoginView.vue", () => ({ default: {} }));
vi.mock("../views/ChatView.vue", () => ({ default: {} }));
vi.mock("../views/NotFoundView.vue", () => ({ default: {} }));

test("直リンクとログイン状態の変化に同じアクセス条件を適用する", async () => {
  const current = () => router.currentRoute.value.matched[0];
  const login = router.resolve("/login").matched[0];
  const chat = router.resolve("/").matched[0];

  await router.push("/");
  expect(current()).toBe(login);
  session.value = { ...signedOut, connected: true };
  await vi.waitFor(() => expect(current()).toBe(chat));
  expect(login.components?.default).not.toBe(chat.components?.default);
  await router.push("/missing");
  expect(current()).toBe(router.resolve("/missing").matched[0]);
  await router.push("/login");
  expect(current()).toBe(chat);
  session.value = signedOut;
  await vi.waitFor(() => expect(current()).toBe(login));
});
