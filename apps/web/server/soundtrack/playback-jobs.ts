import type { Article } from "../../shared/soundtrack/article";
import type { Track } from "../../shared/soundtrack/track";

export interface PlaybackJob {
  owner: string;
  state:
    | { phase: "waiting" | "generating" | "selecting" }
    | { phase: "ready"; article: Article; model: string };
  selected: PromiseWithResolvers<Track[] | null>;
  expiresAt: number;
}

export function createPlaybackJobs(now = Date.now) {
  const entries = new Map<string, PlaybackJob>();
  return (id: string, owner: string, create: boolean) => {
    const existing = entries.get(id);
    if (existing) {
      if (existing.expiresAt > now()) return existing.owner === owner ? existing : undefined;
      existing.selected.resolve(null);
      entries.delete(id);
      return;
    }
    if (!create) return;
    if (entries.size >= 256) {
      const oldest = entries.keys().next();
      if (!oldest.done) {
        entries.get(oldest.value)?.selected.resolve(null);
        entries.delete(oldest.value);
      }
    }
    const job: PlaybackJob = {
      owner,
      state: { phase: "waiting" },
      selected: Promise.withResolvers<Track[] | null>(),
      expiresAt: now() + 15 * 60_000,
    };
    entries.set(id, job);
    return job;
  };
}

export function waitForSelection(selection: Promise<Track[] | null>, signal: AbortSignal) {
  return new Promise<Track[] | null>((resolve) => {
    const cancel = () => resolve(null);
    if (signal.aborted) return cancel();
    signal.addEventListener("abort", cancel, { once: true });
    void selection.then((track) => {
      signal.removeEventListener("abort", cancel);
      resolve(track);
    });
  });
}
