import { expect, test, vi } from "vite-plus/test";
import { articleGeneration, generateArticle } from "./articleGeneration";
import { ERROR_CODES, getErrorMessage } from "./errors";

const { runPrompt } = vi.hoisted(() => ({ runPrompt: vi.fn() }));
vi.mock("./ai", () => ({ ai: { runPrompt } }));
vi.mock("./articlePreview", () => ({
  sanitizeArticleBlock: (html: string) => ({ html, text: "本文" }),
}));

test("失敗理由を残し、自動では再試行せず、再試行時は新しい記事に置き換える", async () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: vi.fn() });
  const generation = articleGeneration("retry-test");
  const models = [{ slug: "dev", displayName: "Dev" }];
  runPrompt.mockImplementationOnce(async (_, onDelta: (delta: string) => void) => {
    onDelta('{"css":"article{}"}\n{"html":"<section>途中</section>"}\n');
    throw ERROR_CODES.RESPONSE_TIMEOUT;
  });
  runPrompt.mockResolvedValueOnce({
    text: '{"css":"article{}"}\n{"html":"<section>完成</section>"}\n',
    searchUnavailable: true,
  });

  await generateArticle("retry-test", generation, "記事", "dev", models);
  expect(generation.status).toBe("failed");
  expect(generation.error).toBe(
    getErrorMessage(ERROR_CODES.RESPONSE_TIMEOUT, ERROR_CODES.REQUEST_FAILED),
  );
  expect(generation.blocks).toHaveLength(1);
  expect(runPrompt).toHaveBeenCalledTimes(1);

  await generateArticle("retry-test", generation, "記事", "dev", models);
  expect(generation.status).toBe("ready");
  expect(generation.searchUnavailable).toBe(true);
  expect(generation.blocks.map(({ html }) => html)).toEqual(["<section>完成</section>"]);
  expect(runPrompt).toHaveBeenCalledTimes(2);
  vi.unstubAllGlobals();
});

test("再起動後は保存済みの生成結果を使い、削除後は復元しない", async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  runPrompt.mockClear();
  runPrompt.mockResolvedValueOnce({
    text: '{"css":"article{}"}\n{"html":"<section>本文</section>"}\n',
  });
  const id = "persistent-test";
  await generateArticle(id, articleGeneration(id), "記事", "dev", []);
  vi.resetModules();
  const restarted = await import("./articleGeneration");
  const restored = restarted.articleGeneration(id);
  expect(restored.status).toBe("ready");
  expect(restored.blocks).toHaveLength(1);
  await restarted.generateArticle(id, restored, "記事", "dev", []);
  expect(runPrompt).toHaveBeenCalledTimes(1);
  restarted.clearArticleGeneration(id);
  expect(restarted.articleGeneration(id).status).toBe("idle");
  vi.unstubAllGlobals();
});
