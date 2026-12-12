import type { Article } from "../../src/soundtrack/article";
import type { selectPlaylist } from "./select";

type Selection = Awaited<ReturnType<typeof selectPlaylist>>;

function createJob(owner: string) {
  return {
    owner,
    generated: undefined as { article: Article; model: string } | undefined,
    osuId: undefined as number | undefined,
    musicRequested: false,
    started: false,
    selecting: false,
    selected: Promise.withResolvers<Selection | null>(),
    expiresAt: Date.now() + 15 * 60_000,
  };
}

export function createPlaybackJobs() {
  const entries = new Map<string, ReturnType<typeof createJob>>();
  return (id: string, owner: string, create: boolean) => {
    const existing = entries.get(id);
    if (existing) {
      if (existing.expiresAt > Date.now()) return existing.owner === owner ? existing : undefined;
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
    const job = createJob(owner);
    entries.set(id, job);
    return job;
  };
}

export function waitForSelection(selection: Promise<Selection | null>, signal: AbortSignal) {
  return new Promise<Selection | null>((resolve) => {
    const cancel = () => resolve(null);
    if (signal.aborted) return cancel();
    signal.addEventListener("abort", cancel, { once: true });
    void selection.then((track) => {
      signal.removeEventListener("abort", cancel);
      resolve(track);
    });
  });
}
