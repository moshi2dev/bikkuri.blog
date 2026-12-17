import type { Filter } from "nostr-tools/filter";
import { LongFormArticle } from "nostr-tools/kinds";
import { SimplePool } from "nostr-tools/pool";
import { sortEvents, type Event } from "nostr-tools/pure";

const pool = new SimplePool();
const timeoutMs = 5_000;
const limit = 10;

async function fetchEvents(relayUrl: string, filter: Filter): Promise<Event[]> {
  const url = new URL(relayUrl);
  if (!/^wss?:\/\//i.test(relayUrl) || url.username || url.password || url.hash) {
    throw new Error("Invalid relay URL");
  }
  const relay = await pool.ensureRelay(url.href, { connectionTimeout: timeoutMs });
  return new Promise((resolve, reject) => {
    const events: Event[] = [];
    const subscription = relay.subscribe([filter], {
      onevent: (event) => events.push(event),
      oneose: () => subscription.close(),
      onclose(reason) {
        clearTimeout(timer);
        // 途中で切断された場合も、ライブラリのタイマーで再度 close しない。
        subscription.oneose = undefined;
        if (subscription.eosed) resolve(events);
        else reject(new Error(reason));
      },
      // nostr-tools は時間切れでも oneose を呼ぶため、先に購読を終了して失敗とする。
      eoseTimeout: timeoutMs * 2,
    });
    const timer = setTimeout(() => subscription.close("timeout"), timeoutMs);
  });
}

export async function listArticles(relayUrl: string) {
  const events = await fetchEvents(relayUrl, { kinds: [LongFormArticle], limit });
  return sortEvents(events)
    .filter((event) => Number.isFinite(new Date(event.created_at * 1000).getTime()))
    .slice(0, limit)
    .map((event) => ({
      id: event.id,
      pubkey: event.pubkey,
      d: event.tags.find(([name]) => name === "d")?.[1],
      title: event.tags.find(([name]) => name === "title")?.[1]?.trim() || "無題",
      updatedAt: new Date(event.created_at * 1000),
      content: event.content,
    }));
}
