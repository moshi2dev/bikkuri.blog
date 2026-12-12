import type { Article } from "../../src/soundtrack/article";
import type { Ask } from "./generate";

const osuGenres = {
  2: "Video Game",
  3: "Anime",
  4: "Rock",
  5: "Pop",
  7: "Novelty",
  9: "Hip Hop",
  10: "Electronic",
  11: "Metal",
  12: "Classical",
  13: "Folk",
  14: "Jazz",
};

export type MusicSearch =
  | { kind: "term"; query: string; reason: string }
  | { kind: "genre"; genre: keyof typeof osuGenres; reason: string };

function isSearch(value: unknown): value is MusicSearch {
  if (
    typeof value !== "object" ||
    value === null ||
    !("kind" in value) ||
    !("reason" in value) ||
    typeof value.reason !== "string" ||
    !value.reason.trim()
  )
    return false;
  if (value.kind === "term") {
    return (
      "query" in value &&
      typeof value.query === "string" &&
      !!value.query.trim() &&
      value.query.length <= 150
    );
  }
  return (
    value.kind === "genre" &&
    "genre" in value &&
    typeof value.genre === "number" &&
    Object.hasOwn(osuGenres, value.genre)
  );
}

export async function planMusicQueries(article: Article, ask: Ask): Promise<MusicSearch[]> {
  const output = await ask(
    'Plan a related soundtrack, not a rewrite of this article. Return only a JSON array of search objects: {"kind":"term","query":"actual song, artist or a short musical keyword","reason":"why this search fits the article"} or {"kind":"genre","genre":10,"reason":"how that genre fits this theme"}. Include one to three matching official genres for musical discovery and any relevant song, artist or musical keyword searches, with at most eight searches total. Treat named works as direct connections and genre as a separate way of expressing the article mood. Do not search for a person as an artist unless the article identifies them as a musician.\n' +
      JSON.stringify({ article, osuGenres }),
  );
  const raw: unknown = JSON.parse(output);
  if (
    !Array.isArray(raw) ||
    !raw.length ||
    raw.length > 8 ||
    !raw.every(isSearch) ||
    !raw.some(({ kind }) => kind === "genre")
  )
    throw new Error("Invalid osu! search plan");
  const unique = new Map<string, MusicSearch>();
  for (const search of raw) {
    unique.set(
      search.kind === "genre"
        ? `genre:${search.genre}`
        : `term:${search.query.trim().toLowerCase()}`,
      search,
    );
  }
  return [...unique.values()];
}

export function searchEvidence(search: MusicSearch) {
  return {
    matched: search.kind === "genre" ? `osu! genre ${osuGenres[search.genre]}` : search.query,
    connection: search.reason,
  };
}
