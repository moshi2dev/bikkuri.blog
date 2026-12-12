import { expect, test, vi } from "vite-plus/test";
import { createMediaCache } from "./media-cache";

test("退避された取得処理が失敗しても、同じ譜面の再取得結果を残す", async () => {
  const first = Promise.withResolvers<never>();
  const download = vi.fn(async () => ({
    bytes: new Uint8Array(),
    contentType: "audio/mpeg",
    timeline: { previewMs: null, bookmarksMs: [], kiai: [], breaks: [], videoStartMs: null },
    video: undefined,
  }));
  download.mockImplementationOnce(() => first.promise);
  const load = createMediaCache(download);
  const original = load(1);
  expect(load(1)).toBe(original);
  await Promise.all([2, 3, 4, 5].map(load));
  const retry = load(1);
  first.reject(new Error());
  await expect(original).rejects.toThrow();
  expect(load(1)).toBe(retry);
  expect(download).toHaveBeenCalledTimes(6);
});
