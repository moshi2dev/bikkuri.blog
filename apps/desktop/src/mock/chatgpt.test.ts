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
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.clearAllMocks();
});

test.each([false, true])("モックで認証から再ログインまで完結する (Tauri: %s)", async (tauri) => {
  isTauri.mockReturnValue(tauri);
  vi.stubEnv("VITE_MOCK_STREAM", "true");
  const storage = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  async function reloadSession() {
    vi.resetModules();
    const { session, sessionReady } = await import("../lib/session");
    await sessionReady;
    return session.value.connected;
  }
  vi.useFakeTimers();
  const { chatgpt } = await import("../lib/chatgpt");
  const { signIn, signOut, handleSignInCallback } = await import("../lib/signIn");
  const { session, sessionReady } = await import("../lib/session");
  await sessionReady;
  const unsubscribe = await chatgpt.onCallback(handleSignInCallback);
  expect(chatgpt.available).toBe(true);
  expect(session.value.connected).toBe(false);
  await signIn();
  expect(session.value.canRunPrompts).toBe(true);
  const [model] = await chatgpt.listModels();
  let count = 0;
  const read = chatgpt.runPrompt(
    { model: model.slug, webSearch: true, article: true, messages: [] },
    (chunk) => {
      if (chunk.length) count++;
    },
  );
  await vi.runAllTimersAsync();
  await read;
  expect(count).toBeGreaterThan(1);
  const onAnswer = vi.fn();
  const answer = chatgpt.runPrompt(
    {
      model: model.slug,
      webSearch: false,
      article: false,
      messages: [{ role: "user", content: "質問" }],
    },
    onAnswer,
  );
  await vi.runAllTimersAsync();
  const { text } = await answer;
  expect(onAnswer).toHaveBeenCalledWith(text);
  expect(text).toContain("橋のたもと");
  expect(await reloadSession()).toBe(true);
  await signOut();
  expect(await reloadSession()).toBe(false);
  expect(session.value.connected).toBe(false);
  await signIn();
  expect(session.value.connected).toBe(true);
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
