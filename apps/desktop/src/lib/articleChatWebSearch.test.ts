import { afterEach, expect, test, vi } from "vite-plus/test";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

test("記事への質問の Web 検索は初期状態でオフになり、再読み込み後も選択を保つ", async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => storage.get(key),
      setItem: (key: string, value: string) => storage.set(key, value),
    },
  });

  for (const enabled of [false, true, false]) {
    vi.resetModules();
    const { webSearch, toggleWebSearch } = await import("./articleChatWebSearch");
    expect(webSearch.value).toBe(enabled);
    toggleWebSearch();
    expect(webSearch.value).toBe(!enabled);
  }
});
