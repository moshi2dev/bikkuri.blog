import { expect, test, vi } from "vite-plus/test";
import { generateArticle } from "./generate";
import { planMusicQueries, type MusicSearch } from "./search-plan";
import { NoTracksError, osuText, selectPlaylist } from "./select";

const config = {
  clientId: "42",
  clientSecret: "test-secret",
  redirectUri: new URL("http://localhost:5174/api/auth/osu/callback"),
};
const article = { title: "osu!で80ppを目指す", blocks: [] };
const queries: MusicSearch[] = [
  { kind: "term", query: "first song", reason: "Named in the article" },
  { kind: "genre", genre: 10, reason: "Matches the energy of the article" },
];

test("prefers osu!'s Unicode title and artist when they are present", () => {
  const set = { title: "Haru", title_unicode: "春", artist: "Kana", artist_unicode: "かな" };
  expect(osuText(set, "title")).toBe("春");
  expect(osuText(set, "artist")).toBe("かな");
  expect(osuText({ ...set, title_unicode: "" }, "title")).toBe("Haru");
});

const upstream: typeof fetch = async (input, init) => {
  const req = new Request(input, init);
  const url = new URL(req.url);
  if (url.pathname.endsWith("/pp/sets")) {
    expect(url.searchParams.get("mods")).toBe("NM");
    return Response.json({
      results: {
        "1": { max_pp: 133.03 },
        "2": { max_pp: 89.33 },
        "3": { max_pp: null },
      },
    });
  }
  if (url.pathname === "/oauth/token") return Response.json({ access_token: "test-token" });
  expect(req.headers.get("Authorization")).toBe("Bearer test-token");
  expect(url.pathname).toBe("/api/v2/beatmapsets/search");
  const q = url.searchParams.get("q");
  expect(q === "first song" || url.searchParams.get("g") === "10").toBe(true);
  const ids = q === "first song" ? [1, 3] : [2];
  return Response.json({
    beatmapsets: ids.map((id) => ({ id, title: `Song ${id}`, artist: "Artist", genre_id: 10 })),
  });
};

test("uses the LLM playlist order from real search results rather than sorting by pp", async () => {
  const tracks = await selectPlaylist(article, queries, config, async () => "[2,1]", upstream);
  expect(tracks.map(({ id, maxPp }) => ({ id, maxPp }))).toEqual([
    { id: 2, maxPp: 89.33 },
    { id: 1, maxPp: 133.03 },
  ]);
});

test("includes verified genre matches even when the topic keyword finds no songs", async () => {
  const plan = await planMusicQueries({ title: "初対面の人に話しかける", blocks: [] }, async () =>
    JSON.stringify(queries),
  );
  const fetchCandidates: typeof fetch = async (input, init) => {
    const url = new URL(new Request(input, init).url);
    if (url.pathname === "/oauth/token") return Response.json({ access_token: "test-token" });
    if (url.searchParams.has("q")) return Response.json({ beatmapsets: [] });
    expect(url.searchParams.get("g")).toBe("10");
    return Response.json({
      beatmapsets: [
        { id: 42, title: "first", artist: "Artist", genre_id: 10 },
        { id: 43, title: "second", artist: "Artist", genre_id: 10 },
        { id: 44, title: "second", artist: "Artist", genre_id: 10 },
        { id: 45, title: "not the selected genre", artist: "Artist", genre_id: 5 },
      ],
    });
  };
  const result = await selectPlaylist(
    { title: "初対面の人に話しかける", blocks: [] },
    plan,
    config,
    async (prompt) => {
      const json = JSON.parse(prompt.slice(prompt.indexOf("\n") + 1));
      expect(json.candidates.map(({ id }: { id: number }) => id)).toEqual([42, 43]);
      return "[43,42]";
    },
    fetchCandidates,
  );
  expect(result.map(({ id }) => id)).toEqual([43, 42]);
});

test("rejects an unverified track without substituting another", async () => {
  await expect(
    selectPlaylist(article, queries, config, async () => "[2,3]", upstream),
  ).rejects.toThrow();
});

test("does not choose tracks when fewer than two meet the target", async () => {
  const ask = vi.fn(async () => "[1,2]");
  await expect(
    selectPlaylist({ ...article, title: "osu!で130ppを目指す" }, queries, config, ask, upstream),
  ).rejects.toBeInstanceOf(NoTracksError);
  expect(ask).not.toHaveBeenCalled();
});

test("publishes verified article blocks before completion without adding music context", async () => {
  const publish = vi.fn();
  const article = await generateArticle(
    "mimifuwacc",
    "The verified GitHub profile is https://github.com/mimifuwacc.",
    async (prompt, delta) => {
      expect(prompt).not.toMatch(/osu!|musicQueries/i);
      delta?.('{"title":"mimifuwaccの公開プロフィール"}\n{"kind":"par');
      expect(publish).toHaveBeenCalledTimes(1);
      delta?.('agraph","text":"GitHubの公開プロフィールを確認しました。"}\n');
      expect(publish).toHaveBeenCalledTimes(2);
      return "";
    },
    publish,
  );
  expect(article.blocks).toEqual([
    { kind: "paragraph", text: "GitHubの公開プロフィールを確認しました。" },
  ]);
});
