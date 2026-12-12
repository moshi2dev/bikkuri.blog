import { performanceTopic, type Article } from "../../src/soundtrack/article";
import { isCover, isTrack, type Track } from "../../src/soundtrack/track";
import { fetchOsuToken, type OsuConfig } from "../osu/oauth";
import type { Ask } from "./generate";

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

export function osuText(value: unknown, key: "title" | "artist") {
  const unicode = field(value, `${key}_unicode`);
  return typeof unicode === "string" && unicode.trim() ? unicode : field(value, key);
}

export async function planMusicQueries(article: Article, ask: Ask) {
  const output = await ask(
    "Suggest song-title, artist, or genre searches for a soundtrack to this existing article. Do not rewrite the article or assume it is about osu!. If it does not discuss songs, choose searchable musical genres or styles that fit its mood. For pp topics prioritize actual song names stated in the article rather than pp alone. Return a JSON array of 1 to 8 distinct short search strings, with no other text.\n" +
      JSON.stringify({ article }),
  );
  const terms: unknown = JSON.parse(output);
  if (
    !Array.isArray(terms) ||
    !terms.length ||
    terms.length > 8 ||
    !terms.every(
      (term: unknown): term is string =>
        typeof term === "string" && !!term.trim() && term.length <= 150,
    )
  )
    throw new Error("Invalid osu! search queries");
  return [...new Set(terms.map((term) => term.trim()))];
}

export async function selectPlaylist(
  article: Article,
  queries: string[],
  config: OsuConfig,
  ask: Ask,
  request = fetch,
): Promise<Track[]> {
  const performance = performanceTopic(article);
  const token = await fetchOsuToken(
    config,
    { grant_type: "client_credentials", scope: "public" },
    request,
  );
  const search = await Promise.all(
    queries.map(async (query) => {
      const url = new URL("https://osu.ppy.sh/api/v2/beatmapsets/search");
      url.searchParams.set("q", query);
      if (performance) url.searchParams.set("s", "ranked");
      const response = await request(url, {
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error("osu! candidate search failed");
      const results = field(await response.json(), "beatmapsets");
      if (!Array.isArray(results)) throw new Error("Invalid osu! search response");
      return results.slice(0, 10).flatMap((value: unknown): Track[] => {
        const cover = field(field(value, "covers"), "cover");
        const track = {
          id: field(value, "id"),
          title: osuText(value, "title"),
          artist: osuText(value, "artist"),
          cover: isCover(cover) ? cover : null,
          maxPp: null,
        };
        return isTrack(track) ? [track] : [];
      });
    }),
  );
  let candidates = [...new Map(search.flat().map((track) => [track.id, track])).values()];
  if (performance && candidates.length) {
    const url = new URL("https://mirror.hinamizawa.ai/v3/osu/pp/sets");
    url.searchParams.set("ids", candidates.map(({ id }) => id).join(","));
    url.searchParams.set("mode", "0");
    url.searchParams.set("mods", "NM");
    const response = await request(url, {
      headers: { "User-Agent": "bikkuri.blog (+https://github.com/moshi2dev/bikkuri.blog)" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error("PP candidate lookup failed");
    const results = field(await response.json(), "results");
    candidates = candidates.flatMap((track) => {
      const maxPp = field(field(results, String(track.id)), "max_pp");
      return typeof maxPp === "number" &&
        Number.isFinite(maxPp) &&
        maxPp > 0 &&
        (performance.target === null || maxPp >= performance.target)
        ? [{ ...track, maxPp }]
        : [];
    });
  }

  if (candidates.length < 2) throw new NoTracksError();
  const output = await ask(
    "Choose several genuinely related songs from these verified osu! beatmapsets. Prioritize songs explicitly discussed in the article; otherwise match the article's subject and mood. For pp topics use the supplied calculated no-mod osu!standard pp as supporting data, not as guaranteed scores. Do not pad the playlist with unrelated tracks or repeat a song by the same artist. Return only a JSON array of distinct numeric beatmapset IDs in playback order; return [] if fewer than two songs are relevant.\n" +
      JSON.stringify({
        article,
        candidates: candidates.map(({ id, title, artist, maxPp }) => ({
          id,
          title,
          artist,
          maxPp,
        })),
      }),
  );
  const ids: unknown = JSON.parse(output);
  if (!Array.isArray(ids) || !ids.every((id: unknown) => typeof id === "number")) {
    throw new Error("ChatGPT returned invalid track IDs");
  }
  if (ids.length < 2) throw new NoTracksError();
  if (new Set(ids).size !== ids.length) throw new Error("ChatGPT repeated a track");
  const songs = new Set<string>();
  return ids.map((id: unknown) => {
    const track = candidates.find((candidate) => candidate.id === id);
    if (!track) throw new Error("ChatGPT selected an unverified beatmapset");
    const key = `${track.artist}\0${track.title}`.normalize("NFKC").toLowerCase();
    if (songs.has(key)) throw new Error("ChatGPT repeated a song across different beatmapsets");
    songs.add(key);
    return track;
  });
}

export class NoTracksError extends Error {}
