import { afterEach, expect, test, vi } from "vite-plus/test";

const { invoke, isTauri, openUrl } = vi.hoisted(() => ({
  invoke: vi.fn(),
  isTauri: vi.fn(),
  openUrl: vi.fn(),
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.resetModules();
  vi.clearAllMocks();
});

test.each([false, true])("モックで認証から再ログインまで完結する (Tauri: %s)", async (tauri) => {
  isTauri.mockReturnValue(tauri);
  vi.stubEnv("VITE_MOCK_STREAM", "true");
  vi.useFakeTimers();
  const { chatgpt } = await import("../lib/chatgpt");
  const callback = vi.fn();
  const unsubscribe = await chatgpt.onCallback(callback);
  expect(chatgpt.available).toBe(true);
  expect((await chatgpt.getSession()).connected).toBe(false);
  await chatgpt.signIn();
  expect((await chatgpt.getSession()).canRunPrompts).toBe(true);
  const [model] = await chatgpt.listModels();
  const stream = chatgpt.runPrompt({ model: model.slug, webSearch: true, messages: [] });
  let count = 0;
  const read = (async () => {
    for await (const chunk of stream) if (chunk.text.length) count++;
  })();
  await vi.runAllTimersAsync();
  await read;
  expect(count).toBeGreaterThan(1);
  await chatgpt.signOut();
  expect((await chatgpt.getSession()).connected).toBe(false);
  await chatgpt.signIn();
  expect((await chatgpt.getSession()).connected).toBe(true);
  expect(callback).toHaveBeenCalledTimes(2);
  unsubscribe();
  expect(invoke).not.toHaveBeenCalled();
  expect(openUrl).not.toHaveBeenCalled();
});

test("モックを指定しない場合は Tauri からセッションを取得する", async () => {
  isTauri.mockReturnValue(true);
  vi.stubEnv("VITE_MOCK_STREAM", undefined);
  const { chatgpt } = await import("../lib/chatgpt");
  const session = { connected: true, email: null, canRunPrompts: true };
  invoke.mockResolvedValueOnce(session);
  expect(await chatgpt.getSession()).toBe(session);
});
