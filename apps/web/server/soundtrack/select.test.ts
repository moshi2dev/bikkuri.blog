import { expect, test } from "vite-plus/test";
import { demoArticles } from "../../src/soundtrack/demo";
import { NoPpTrackError, selectTrack } from "./select";

const request: typeof fetch = async (input) => {
  const url = new URL(new Request(input).url);
  expect(url.searchParams.get("mode")).toBe("0");
  expect(url.searchParams.get("mods")).toBe("NM");
  return Response.json({
    results: {
      "6848": { max_pp: 133.03 },
      "64083": { max_pp: 89.33 },
      "2523137": { max_pp: null },
      "1": { max_pp: 130 },
    },
  });
};

test("chooses a catalog track that actually reaches the pp target", async () => {
  await expect(selectTrack(demoArticles[0], request)).resolves.toEqual({ id: 6848, maxPp: 133.03 });
});

test("does not mislabel a track below the goal as a match", async () => {
  await expect(
    selectTrack({ id: "more-pp", title: "osu!で１４０ＰＰを目指す", paragraphs: [] }, request),
  ).rejects.toBeInstanceOf(NoPpTrackError);
});
