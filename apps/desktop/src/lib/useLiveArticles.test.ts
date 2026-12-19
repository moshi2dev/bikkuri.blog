import { expect, test, vi } from "vite-plus/test";
import { effectScope, nextTick, ref } from "vue";
import { subscribeEvents } from "./nostr";
import { useLiveArticles } from "./useLiveArticles";

vi.mock("./nostr", () => ({ subscribeEvents: vi.fn(async () => {}) }));

test("starts immediately, reconnects after a disconnect and stops when the relay changes", async ({
  onTestFinished,
}) => {
  vi.useFakeTimers();
  const scope = effectScope();
  onTestFinished(() => {
    scope.stop();
    vi.useRealTimers();
  });
  const url = ref("wss://first.example/");
  const list = scope.run(() => useLiveArticles(() => url.value))!;
  const first = vi.mocked(subscribeEvents).mock.calls[0];
  expect(first[0]).toBe(url.value);
  first[3].oneose();
  expect(list.status.value).toBe("live");
  first[3].onclose();
  expect(list.status.value).toBe("reconnecting");
  await vi.advanceTimersByTimeAsync(5_000);
  expect(first[2].aborted).toBe(true);
  const second = vi.mocked(subscribeEvents).mock.calls[1];
  expect(second[0]).toBe(url.value);

  url.value = "wss://second.example/";
  await nextTick();
  expect(second[2].aborted).toBe(true);
  expect(vi.mocked(subscribeEvents).mock.calls[2][0]).toBe(url.value);
});
