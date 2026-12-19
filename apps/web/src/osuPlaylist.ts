import * as v from "valibot";
import searchPrompt from "../../desktop/src-tauri/src/chatgpt/prompts/playlist_search.txt";
import rankingPrompt from "../../desktop/src-tauri/src/chatgpt/prompts/playlist_ranking.txt";
import { complete } from "./aiSakura";
import type { WebEnv } from "./env";

const search = v.variant("kind", [
  v.object({
    kind: v.literal("term"),
    query: v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(150)),
    evidence: v.pipe(v.string(), v.trim(), v.nonEmpty(), v.maxLength(240)),
  }),
  v.object({
    kind: v.literal("genre"),
    genre: v.picklist([2, 3, 4, 5, 7, 9, 10, 11, 12, 13, 14]),
  }),
]);
const plan = v.pipe(v.array(search), v.minLength(1), v.maxLength(8));
const beatmap = v.object({
  id: v.pipe(v.number(), v.safeInteger(), v.minValue(1)),
  title: v.string(),
  artist: v.string(),
  title_unicode: v.nullish(v.string()),
  artist_unicode: v.nullish(v.string()),
  genre_id: v.optional(v.number()),
  source: v.nullish(v.string()),
  tags: v.nullish(v.string()),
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

function normalize(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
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
  const terms = queries.filter(({ kind }) => kind === "term");
  const searches = terms.length ? terms : queries;
  const candidates = new Map<
    number,
    {
      track: ReturnType<typeof track>;
      source?: string | null;
      tags?: string | null;
      evidence?: string;
    }
  >();
  // 検索結果の先頭だけで候補が埋まらないように、各検索から均等に拾う。
  const perQuery = Math.min(30, Math.floor(60 / searches.length));
  for (const item of searches) {
    const term = item.kind === "term" ? normalize(item.query) : "";
    if (item.kind === "term" && (!article.includes(item.evidence) || term.length < 2)) continue;
    const query =
      item.kind === "term"
        ? new URLSearchParams({ q: item.query })
        : new URLSearchParams({ g: String(item.genre) });
    const { beatmapsets } = v.parse(
      v.object({ beatmapsets: v.array(v.unknown()) }),
      await findSets(query),
    );
    let found = 0;
    for (const raw of beatmapsets) {
      if (found >= perQuery) break;
      const set = v.safeParse(beatmap, raw);
      if (!set.success || (item.kind === "genre" && item.genre !== set.output.genre_id)) continue;
      const { id, title, artist, title_unicode, artist_unicode, source, tags } = set.output;
      if (
        item.kind === "term" &&
        ![title, artist, title_unicode, artist_unicode, source, tags].some(
          (value) => value && normalize(value).includes(term),
        )
      )
        continue;
      if (candidates.has(id)) continue;
      candidates.set(id, {
        track: track(set.output),
        source: source?.slice(0, 240),
        tags: tags?.slice(0, 400),
        evidence: item.kind === "term" ? item.evidence : undefined,
      });
      found++;
    }
  }
  if (!candidates.size) throw new Error("NO_TRACKS_FOUND");
  if (candidates.size === 1) return [...candidates.values()].map(({ track }) => track);

  // AI が選んだ順番だけを使い、再生先と表示内容は検索結果に限定する。
  const songs = [...candidates.values()].map(({ track: { id, title, artist }, ...metadata }) => ({
    id,
    title,
    artist,
    ...metadata,
  }));
  const ranking = await complete(
    env,
    model,
    `${rankingPrompt}記事: ${article}\n候補: ${JSON.stringify(songs)}`,
  );
  const ids = v.parse(v.pipe(v.array(v.number()), v.minLength(1)), JSON.parse(ranking));
  if (ids.length !== new Set(ids).size) throw new Error("INVALID_PLAYLIST");
  return ids.map((id) => {
    const selected = candidates.get(id);
    if (!selected) throw new Error("INVALID_PLAYLIST");
    return selected.track;
  });
}
