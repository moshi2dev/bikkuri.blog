import * as v from "valibot";
import searchPrompt from "../../desktop/src-tauri/src/chatgpt/prompts/playlist_search.txt";
import rankingPrompt from "../../desktop/src-tauri/src/chatgpt/prompts/playlist_ranking.txt";
import { complete } from "./aiSakura";
import type { WebEnv } from "./env";

const search = v.variant("kind", [
  v.object({
    kind: v.literal("term"),
    query: v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(150)),
  }),
  v.object({
    kind: v.literal("genre"),
    genre: v.picklist([2, 3, 4, 5, 7, 9, 10, 11, 12, 13, 14]),
  }),
]);
const plan = v.pipe(
  v.array(search),
  v.maxLength(8),
  v.check((items) => items.some((item) => item.kind === "genre")),
);
const beatmap = v.object({
  id: v.pipe(v.number(), v.safeInteger(), v.minValue(1)),
  title: v.string(),
  artist: v.string(),
  title_unicode: v.nullish(v.string()),
  artist_unicode: v.nullish(v.string()),
  genre_id: v.optional(v.number()),
  covers: v.optional(v.object({ cover: v.nullish(v.string()) })),
});

function track(set: v.InferOutput<typeof beatmap>) {
  const cover = set.covers?.cover;
  return {
    id: set.id,
    title: (set.title_unicode?.trim() || set.title).slice(0, 240),
    artist: (set.artist_unicode?.trim() || set.artist).slice(0, 240),
    cover: cover?.startsWith("https://assets.ppy.sh/") ? cover : undefined,
  };
}

export async function selectPlaylist(
  env: WebEnv["Bindings"],
  { model, article }: { model: string; article: string },
  findSets: (query: URLSearchParams) => Promise<unknown>,
) {
  const queries = v.parse(
    plan,
    JSON.parse(await complete(env, model, searchPrompt + "記事: " + article)),
  );
  const candidates = new Map<number, ReturnType<typeof track>>();
  // 検索結果の先頭だけで候補が埋まらないように、各検索から均等に拾う。
  const perQuery = Math.min(30, Math.floor(60 / queries.length));
  for (const item of queries) {
    const query =
      item.kind === "term"
        ? new URLSearchParams({ q: item.query })
        : new URLSearchParams({ g: String(item.genre), sort: "plays_desc" });
    const { beatmapsets } = v.parse(
      v.object({ beatmapsets: v.array(v.unknown()) }),
      await findSets(query),
    );
    for (const raw of beatmapsets.slice(0, perQuery)) {
      const set = v.safeParse(beatmap, raw);
      if (!set.success || (item.kind === "genre" && item.genre !== set.output.genre_id)) continue;
      candidates.set(set.output.id, track(set.output));
    }
  }
  if (candidates.size < 2) throw new Error("NO_TRACKS_FOUND");

  // AI が選んだ順番だけを使い、再生先と表示内容は検索結果に限定する。
  const songs = [...candidates.values()].map(({ id, title, artist }) => ({ id, title, artist }));
  const ranking = await complete(
    env,
    model,
    `${rankingPrompt}記事: ${article}\n候補: ${JSON.stringify(songs)}`,
  );
  const ids = v.parse(v.pipe(v.array(v.number()), v.minLength(2)), JSON.parse(ranking));
  if (ids.length !== new Set(ids).size) throw new Error("INVALID_PLAYLIST");
  return ids.map((id) => {
    const selected = candidates.get(id);
    if (!selected) throw new Error("INVALID_PLAYLIST");
    return selected;
  });
}
