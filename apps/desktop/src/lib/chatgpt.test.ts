import { afterEach, expect, test, vi } from "vite-plus/test";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

test("Tauri SDKのChannelをIPC用に変換して差分を受け取る", async () => {
  type Packet = { index: number; message?: string; end?: boolean };
  let deliver: ((packet: Packet) => void) | undefined;
  const invoke = vi.fn(async (_command: string, args: unknown) => {
    expect(JSON.parse(JSON.stringify(args))).toMatchObject({
      article: true,
      onDelta: "__CHANNEL__:7",
    });
    deliver?.({ index: 0, message: "章" });
    deliver?.({ index: 1, end: true });
    return { text: "章" };
  });
  const unregisterCallback = vi.fn();
  vi.stubGlobal("window", {
    isTauri: true,
    __TAURI_INTERNALS__: {
      invoke,
      unregisterCallback,
      transformCallback(callback: (packet: Packet) => void) {
        deliver = callback;
        return 7;
      },
    },
  });
  vi.stubEnv("VITE_MOCK_STREAM", undefined);
  const { chatgpt } = await import("./chatgpt");
  const onDelta = vi.fn();
  const response = await chatgpt.runPrompt(
    {
      model: "dev",
      article: true,
      webSearch: false,
      messages: [{ role: "user", content: "記事" }],
    },
    onDelta,
  );
  expect(invoke).toHaveBeenCalledWith("run_prompt", expect.anything(), undefined);
  expect(onDelta).toHaveBeenCalledWith("章");
  expect(unregisterCallback).toHaveBeenCalledWith(7);
  expect(response.text).toBe("章");
});
