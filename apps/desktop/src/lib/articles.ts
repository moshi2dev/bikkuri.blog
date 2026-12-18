import { LongFormArticle } from "nostr-tools/kinds";
import { sortEvents, type Event } from "nostr-tools/pure";
import { fetchEvents } from "./nostr";

const limit = 10;

export type Article = NonNullable<ReturnType<typeof toArticle>>;

function toArticle({ id, pubkey, tags, created_at, content }: Event) {
  const updatedAt = new Date(created_at * 1000);
  if (Number.isNaN(updatedAt.getTime())) return;

  let d: string | undefined;
  let title: string | undefined;
  for (const [name, value] of tags) {
    if (name === "d") d ??= value;
    if (name === "title") title ??= value;
  }

  // 他のクライアントからの投稿も読むため、表示用のタイトルだけを取得時に整える。
  return { id, pubkey, d, title: title?.trim() || "無題", updatedAt, content };
}

export async function listArticles(relayUrl: string) {
  const events = await fetchEvents(relayUrl, { kinds: [LongFormArticle], limit });
  return sortEvents(events)
    .map(toArticle)
    .filter((article) => article !== undefined)
    .slice(0, limit);
}

export async function getArticle(
  relayUrl: string,
  { id, pubkey, d }: Pick<Article, "id" | "pubkey" | "d">,
) {
  // 編集でイベント ID が変わるため、d タグがない場合だけ ID を使う。
  const target = d === undefined ? { ids: [id] } : { authors: [pubkey], "#d": [d] };
  const events = await fetchEvents(relayUrl, { kinds: [LongFormArticle], ...target, limit: 1 });
  // #d は複数の d タグのどれにも一致するため、一覧と同じく先頭の値で判定する。
  return sortEvents(events)
    .map(toArticle)
    .find((article) => article && (d === undefined || article.d === d));
}
