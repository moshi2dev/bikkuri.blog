import { LongFormArticle } from "nostr-tools/kinds";
import { sortEvents } from "nostr-tools/pure";
import { fetchEvents } from "./nostr";

const limit = 10;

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
