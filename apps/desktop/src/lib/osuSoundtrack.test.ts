import { VueQueryPlugin } from "@tanstack/vue-query";
import { expect, test, vi } from "vite-plus/test";
import { createApp } from "vue";
import { osuProfile } from "./osu";
import { loadTrackAudio, useSelectPlaylist } from "./osuSoundtrack";
import { webRequest } from "./webRequest";

vi.mock("./platform", () => ({ isWeb: true }));
vi.mock("./webRequest", () => ({ webRequest: vi.fn() }));

test("Web では記事を開き直しても同じ選曲を共有し、譜面セットの音源を直接再生する", async () => {
  const select = createApp({}).use(VueQueryPlugin).runWithContext(useSelectPlaylist);
  vi.mocked(webRequest).mockImplementation(async () => Response.json([{ id: 42 }]));
  osuProfile.value = { id: 1, username: "user" };
  const first = select("first", "model", "本文");
  const again = select("again", "model", "本文");
  expect(await first).toEqual(await again);
  await select("after", "model", "本文");
  expect(webRequest).toHaveBeenCalledExactlyOnceWith("/api/osu/playlist", {
    model: "model",
    article: "本文",
  });
  osuProfile.value = { id: 2, username: "other" };
  await select("other", "model", "本文");
  expect(webRequest).toHaveBeenCalledTimes(2);
  expect(await loadTrackAudio("other", 42)).toBe("https://osu.direct/api/media/audio/set/42");
});
