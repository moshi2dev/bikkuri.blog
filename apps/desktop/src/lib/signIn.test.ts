import { expect, test, vi } from "vite-plus/test";
import { chatgpt } from "./chatgpt";
import { session, sessionReady } from "./session";
import { handleSignInCallback } from "./signIn";

const { invoke, listen } = vi.hoisted(() => ({
  invoke: vi.fn().mockResolvedValue({ connected: false, email: null, canRunPrompts: false }),
  listen: vi.fn(),
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));
vi.mock("@tauri-apps/api/event", () => ({ listen }));

test("ディープリンクを開かなくても認証完了の通知でセッションを更新する", async () => {
  await sessionReady;
  expect(session.value.connected).toBe(false);
  const handlers = new Map<string, (event: { payload: string }) => Promise<void>>();
  listen.mockImplementation(
    (name: string, handler: (event: { payload: string }) => Promise<void>) => {
      handlers.set(name, handler);
      return () => handlers.delete(name);
    },
  );
  const unsubscribe = await chatgpt.onCallback(handleSignInCallback);
  invoke.mockResolvedValueOnce({ connected: true, email: null, canRunPrompts: true });
  await handlers.get("chatgpt:sign-in")?.({ payload: "connected" });
  expect(session.value.connected).toBe(true);
  unsubscribe();
});
