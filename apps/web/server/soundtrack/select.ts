import type { Article } from "../../shared/soundtrack/article";
import type { Track } from "../../shared/soundtrack/track";
import type { OsuConfig } from "../osu/oauth";
import type { Ask } from "./ask";
import type { MusicSearch } from "./search-plan";
import { findCandidates } from "./candidates";

function performanceTopic(article: Article) {
  const text = [
    article.title,
    ...article.blocks.flatMap((block) => (block.kind === "list" ? block.items : [block.text])),
  ]
    .join("\n")
    .normalize("NFKC");
  if (!/(?:^|[^a-z])pp(?![a-z])|performance points?/i.test(text)) return null;
  const target = article.title.normalize("NFKC").match(/(\d{1,4})\s*pp(?![a-z])/i);
  return { target: target ? Number(target[1]) : null };
}

export async function selectPlaylist(
  article: Article,
  queries: MusicSearch[],
  config: OsuConfig,
  ask: Ask,
  request = fetch,
  signal?: AbortSignal,
): Promise<Track[]> {
  const fetchCandidates: typeof fetch = (input, init) => {
    signal?.throwIfAborted();
    if (!signal) return request(input, init);
    return request(input, {
      ...init,
      signal: init?.signal ? AbortSignal.any([signal, init.signal]) : signal,
    });
  };
  const candidates = await findCandidates(
    queries,
    config,
    performanceTopic(article),
    fetchCandidates,
  );
  signal?.throwIfAborted();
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
