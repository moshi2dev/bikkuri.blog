import { performanceTopic, type Article } from "../../src/soundtrack/article";
import { isCover, isTrack, type Track } from "../../src/soundtrack/track";
import { fetchOsuToken, type OsuConfig } from "../osu/oauth";
import type { Ask } from "./generate";
import { searchEvidence, type MusicSearch } from "./search-plan";

interface Candidate extends Track {
  tags: string | null;
  bpm: number | null;
  evidence: ReturnType<typeof searchEvidence>[];
}

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

export function osuText(value: unknown, key: "title" | "artist") {
  const unicode = field(value, `${key}_unicode`);
  return typeof unicode === "string" && unicode.trim() ? unicode : field(value, key);
}

function songKey({ artist, title }: Track) {
  return `${artist.trim()}\0${title.trim()}`.normalize("NFKC").toLowerCase();
}

async function calculatedPp(candidates: Candidate[], request: typeof fetch) {
  const groups = Array.from({ length: Math.ceil(candidates.length / 100) }, (_, index) =>
    candidates.slice(index * 100, (index + 1) * 100),
  );
  return (
    await Promise.all(
      groups.map(async (group) => {
        const url = new URL("https://mirror.hinamizawa.ai/v3/osu/pp/sets");
        url.searchParams.set("ids", group.map(({ id }) => id).join(","));
        url.searchParams.set("mode", "0");
        url.searchParams.set("mods", "NM");
        const response = await request(url, {
          headers: { "User-Agent": "bikkuri.blog (+https://github.com/moshi2dev/bikkuri.blog)" },
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) throw new Error("PP candidate lookup failed");
        const results = field(await response.json(), "results");
        return group.flatMap((track) => {
          const maxPp = field(field(results, String(track.id)), "max_pp");
          return typeof maxPp === "number" && Number.isFinite(maxPp) && maxPp > 0
            ? [{ ...track, maxPp }]
            : [];
        });
      }),
    )
  ).flat();
}

export async function selectPlaylist(
  article: Article,
  queries: MusicSearch[],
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
      if (query.kind === "term") url.searchParams.set("q", query.query);
      else {
        url.searchParams.set("g", String(query.genre));
        url.searchParams.set("sort", "plays_desc");
      }
      if (performance) {
        url.searchParams.set("s", "ranked");
        url.searchParams.set("m", "0");
      }
      const response = await request(url, {
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error("osu! candidate search failed");
      const results = field(await response.json(), "beatmapsets");
      if (!Array.isArray(results)) throw new Error("Invalid osu! search response");
      const unique = new Set<string>();
      return results.flatMap((value: unknown): Candidate[] => {
        if (query.kind === "genre" && field(value, "genre_id") !== query.genre) return [];
        const cover = field(field(value, "covers"), "cover");
        const track = {
          id: field(value, "id"),
          title: osuText(value, "title"),
          artist: osuText(value, "artist"),
          cover: isCover(cover) ? cover : null,
          maxPp: null,
        };
        if (!isTrack(track)) return [];
        const song = songKey(track);
        if (!unique.has(song) && unique.size >= 24) return [];
        unique.add(song);
        const tags = field(value, "tags");
        const bpm = field(value, "bpm");
        return [
          {
            ...track,
            tags: typeof tags === "string" ? tags.slice(0, 240) : null,
            bpm: typeof bpm === "number" && Number.isFinite(bpm) ? bpm : null,
            evidence: [searchEvidence(query)],
          },
        ];
      });
    }),
  );
  const byId = new Map<number, Candidate>();
  for (const track of search.flat()) {
    const entry = byId.get(track.id);
    if (entry) entry.evidence.push(...track.evidence);
    else byId.set(track.id, track);
  }
  const results = [...byId.values()];
  const eligible = performance
    ? (await calculatedPp(results, request)).filter(
        ({ maxPp }) => performance.target === null || maxPp >= performance.target,
      )
    : results;
  const songs = new Map<string, Candidate>();
  for (const track of eligible) {
    const key = songKey(track);
    const current = songs.get(key);
    if (!current || track.evidence.length > current.evidence.length) songs.set(key, track);
  }
  const candidates = [...songs.values()];

  if (candidates.length < 2) throw new NoTracksError();
  const output = await ask(
    "Rank at least two verified osu! songs as an ordered soundtrack for the article. Each candidate comes with verified search metadata and an explicit reason the search relates to the article. Prioritize works named in the article; musical mood is also a real relationship for non-musical articles, so a matching track does not have to mention the subject in its title. Use the genre evidence, tags and tempo to distinguish the best matches. Do not pad with unrelated tracks or claim calculated pp is guaranteed. Return only a JSON array of distinct numeric beatmapset IDs in playback order.\n" +
      JSON.stringify({
        article,
        candidates: candidates.map(({ id, title, artist, maxPp, tags, bpm, evidence }) => ({
          id,
          title,
          artist,
          maxPp,
          tags,
          bpm,
          evidence,
        })),
      }),
  );
  const ids: unknown = JSON.parse(output);
  if (!Array.isArray(ids) || !ids.every((id: unknown) => typeof id === "number")) {
    throw new Error("ChatGPT returned invalid track IDs");
  }
  if (ids.length < 2) throw new NoTracksError();
  if (new Set(ids).size !== ids.length) throw new Error("ChatGPT repeated a track");
  return ids.map((id: unknown) => {
    const track = candidates.find((candidate) => candidate.id === id);
    if (!track) throw new Error("ChatGPT selected an unverified beatmapset");
    const { title, artist, cover, maxPp } = track;
    return { id: track.id, title, artist, cover, maxPp };
  });
}

export class NoTracksError extends Error {}
