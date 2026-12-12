import { expect, test, vi } from "vite-plus/test";
import { generateArticle } from "./generate";
import { NoPpTrackError, selectTrack } from "./select";

const config = {
  clientId: "42",
  clientSecret: "test-secret",
  redirectUri: new URL("http://localhost:5174/api/auth/osu/callback"),
};
const article = {
  title: "osu!で80ppを目指す",
  blocks: [],
};

const upstream: typeof fetch = async (input, init) => {
  const req = new Request(input, init);
  const url = new URL(req.url);
  if (url.pathname.endsWith("/pp/sets")) {
    expect(url.searchParams.get("mode")).toBe("0");
    expect(url.searchParams.get("mods")).toBe("NM");
    return Response.json({
      results: {
        "6848": { max_pp: 133.03 },
        "64083": { max_pp: 89.33 },
        "2523137": { max_pp: null },
      },
    });
  }
  if (url.pathname === "/oauth/token") return Response.json({ access_token: "test-token" });
  expect(req.headers.get("Authorization")).toBe("Bearer test-token");
  const id = Number(url.pathname.split("/").at(-1));
  return Response.json({ id, title: `Song ${id}`, artist: "Test artist" });
};

test("plays the LLM's choice between verified pp candidates, not the highest pp track", async () => {
  const ask = vi.fn(async () => "64083");
  await expect(selectTrack(article, config, ask, upstream)).resolves.toEqual({
    id: 64083,
    maxPp: 89.33,
  });
  expect(ask).toHaveBeenCalledTimes(1);
});

test("does not substitute another track if the LLM selects an ineligible ID", async () => {
  await expect(selectTrack(article, config, async () => "2523137", upstream)).rejects.toThrow();
});

test("does not make up pp candidates when no licensed set reaches the target", async () => {
  const ask = vi.fn(async () => "6848");
  await expect(
    selectTrack({ ...article, title: "osu!で１４０ＰＰを目指す" }, config, ask, upstream),
  ).rejects.toBeInstanceOf(NoPpTrackError);
  expect(ask).not.toHaveBeenCalled();
});

test("uses generated article blocks and rejects outputs outside the Vue block schema", async () => {
  const generated = {
    title: "osu!の練習",
    blocks: [
      { kind: "list", items: Array.from({ length: 10 }, (_, index) => `練習 ${index + 1}`) },
    ],
  };
  await expect(
    generateArticle("osu!の練習", async () => JSON.stringify(generated)),
  ).resolves.toEqual(generated);
  await expect(
    generateArticle("osu!の練習", async () => '{"title":"Test","blocks":[{"kind":"html"}]}'),
  ).rejects.toThrow();
});
