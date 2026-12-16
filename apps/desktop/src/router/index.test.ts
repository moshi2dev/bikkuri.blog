import { expect, test, vi } from "vite-plus/test";
import { ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { installAccessGuard } from "./access";
import { routes } from "./routes";

vi.mock("../views/LoginView.vue", () => ({ default: {} }));
vi.mock("../views/ChatView.vue", () => ({ default: {} }));
vi.mock("../views/NotFoundView.vue", () => ({ default: {} }));

test("直リンクとログイン状態の変化に同じアクセス条件を適用する", async ({ onTestFinished }) => {
  const connected = ref(false);
  const router = createRouter({ history: createMemoryHistory(), routes });
  onTestFinished(installAccessGuard(router, Promise.resolve(), () => connected.value));
  const current = () => router.currentRoute.value.matched[0];
  const login = router.resolve("/login").matched[0];
  const chat = router.resolve("/").matched[0];

  await router.push("/");
  expect(current()).toBe(login);
  connected.value = true;
  await vi.waitFor(() => expect(current()).toBe(chat));
  expect(login.components?.default).not.toBe(chat.components?.default);
  await router.push("/missing");
  expect(current()).toBe(router.resolve("/missing").matched[0]);
  await router.push("/login");
  expect(current()).toBe(chat);
  connected.value = false;
  await vi.waitFor(() => expect(current()).toBe(login));
});
