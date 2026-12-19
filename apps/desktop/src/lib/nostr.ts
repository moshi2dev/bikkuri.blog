import type { Filter } from "nostr-tools/filter";
import { SimplePool } from "nostr-tools/pool";
import type { Event } from "nostr-tools/pure";

const pool = new SimplePool();
const timeoutMs = 5_000;

export function parseRelayUrl(relayUrl: string) {
  const url = new URL(relayUrl);
  if (!/^wss?:\/\//i.test(relayUrl) || url.username || url.password || url.hash) {
    throw new Error("Invalid relay URL");
  }
  return url;
}

export async function connectRelay(relayUrl: string) {
  return pool.ensureRelay(parseRelayUrl(relayUrl).href, { connectionTimeout: timeoutMs });
}

export async function subscribeEvents(
  relayUrl: string,
  filter: Filter,
  signal: AbortSignal,
  handlers: { onevent: (event: Event) => void; oneose: () => void; onclose: () => void },
) {
  const relay = await connectRelay(relayUrl);
  if (signal.aborted) return;
  relay.subscribe([filter], { ...handlers, abort: signal, eoseTimeout: timeoutMs });
}

export async function fetchEvents(relayUrl: string, filter: Filter): Promise<Event[]> {
  const relay = await connectRelay(relayUrl);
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
