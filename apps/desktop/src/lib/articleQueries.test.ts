import { QueryClient, useQuery } from "@tanstack/vue-query";
import { expect, test, vi } from "vite-plus/test";
import { effectScope, nextTick, ref } from "vue";
import { articleListQuery } from "./articleQueries";
import { listArticles } from "./articles";

vi.mock("./articles", () => ({ listArticles: vi.fn(async () => []) }));

test("リレー切り替え後は一覧を消し、手動更新を待つ", async ({ onTestFinished }) => {
  const first = "ws://127.0.0.1:8080/";
  const second = "wss://relay.example.com/";
  const url = ref(first);
  const scope = effectScope();
  onTestFinished(() => scope.stop());
  const list = scope.run(() => useQuery(() => articleListQuery(url.value), new QueryClient()))!;
  await list.refetch();
  expect(list.data.value).toEqual([]);

  url.value = second;
  await nextTick();
  expect(list.data.value).toBeUndefined();
  expect(listArticles).toHaveBeenCalledTimes(1);

  await list.refetch();
  expect(listArticles).toHaveBeenLastCalledWith(second);
});
