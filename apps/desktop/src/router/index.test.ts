import { expect, test, vi } from "vite-plus/test";
import { ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { installAccessGuard } from "./access";
import { routes } from "./routes";

vi.mock("../views/LoginView.vue", () => ({ default: {} }));
vi.mock("../views/SettingsView.vue", () => ({ default: {} }));
vi.mock("../views/ArticlesView.vue", () => ({ default: {} }));
vi.mock("../views/WriteArticleView.vue", () => ({ default: {} }));
vi.mock("../views/ArticleView.vue", () => ({ default: {} }));
vi.mock("../views/NotFoundView.vue", () => ({ default: {} }));

test("直リンクとログイン状態の変化に同じアクセス条件を適用する", async ({ onTestFinished }) => {
  const connected = ref(false);
  const router = createRouter({ history: createMemoryHistory(), routes });
  onTestFinished(installAccessGuard(router, Promise.resolve(), () => connected.value));
  const current = () => router.currentRoute.value.matched[0];
  const login = router.resolve("/login").matched[0];
  const articles = router.resolve("/").matched[0];

  const settings = router.resolve("/settings").matched[0];
  const write = router.resolve("/write").matched[0];
  await router.push("/write");
  expect(current()).toBe(login);
  await router.push("/settings");
  expect(current()).toBe(login);
  await router.push("/");
  expect(current()).toBe(login);
  connected.value = true;
  await vi.waitFor(() => expect(current()).toBe(articles));
  expect(login.components?.default).not.toBe(articles.components?.default);
  await router.push("/write");
  expect(current()).toBe(write);
  await router.push("/missing");
  expect(current()).toBe(router.resolve("/missing").matched[0]);
  await router.push("/login");
  expect(current()).toBe(articles);
  await router.push("/settings");
  expect(current()).toBe(settings);
  await router.push("/");
  expect(current()).toBe(articles);
  await router.push("/settings");
  connected.value = false;
  await vi.waitFor(() => expect(current()).toBe(login));
});

test("記事詳細はログイン後だけ開けて、URL から記事のアドレスを復元できる", async ({
  onTestFinished,
}) => {
  const connected = ref(false);
  const router = createRouter({ history: createMemoryHistory(), routes });
  onTestFinished(installAccessGuard(router, Promise.resolve(), () => connected.value));
  const address = `30023:${"a".repeat(64)}: 記事/1:追記?#% `;
  const { href } = router.resolve({ name: "article", params: { address } });

  await router.push(href);
  expect(router.currentRoute.value.name).toBe("login");
  connected.value = true;
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("articles"));
  await router.push(href);
  expect(router.currentRoute.value.name).toBe("article");
  expect(router.currentRoute.value.params.address).toBe(address);
});
