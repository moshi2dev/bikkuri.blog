import { LongFormArticle } from "nostr-tools/kinds";
import { sortEvents, type Event } from "nostr-tools/pure";
import { keccak256, stringToBytes } from "viem";
import * as v from "valibot";
import { fetchEvents } from "./nostr";
import { tipAddress } from "./tip";

export const articleListFilter = { kinds: [LongFormArticle], limit: 10 };
const articleAddress = new RegExp(`^${LongFormArticle}:([0-9a-f]{64}):(.*)$`, "s");
const eventId = /^[0-9a-f]{64}$/;

export function isArticleAddress(address: string) {
  return articleAddress.test(address) || eventId.test(address);
}

export type Article = NonNullable<ReturnType<typeof toArticle>>;

function toArticle(event: Event) {
  const { id, pubkey, tags, created_at, content } = event;
  const updatedAt = new Date(created_at * 1000);
  if (Number.isNaN(updatedAt.getTime())) return;

  let d: string | undefined;
  let title: string | undefined;
  let imageUrl: string | undefined;
  for (const [name, value] of tags) {
    if (name === "d") d ??= value;
    if (name === "title") title ??= value;
    if (name === "image" && !imageUrl && value) {
      try {
        const url = new URL(value);
        if (
          (url.protocol === "https:" || url.protocol === "http:") &&
          !url.username &&
          !url.password
        ) {
          imageUrl = url.href;
        }
      } catch {
        continue;
      }
    }
  }

  // 編集後も同じ URL で開けるよう、d タグがない場合だけイベント ID を使う。
  const address = d === undefined ? id : `${LongFormArticle}:${pubkey}:${d}`;
  const recipients = tags.filter(([name]) => name === "jpyc-recipient");
  const recipient =
    recipients.length === 1 && recipients[0].length === 2 ? recipients[0][1] : undefined;
  return {
    id,
    address,
    pubkey,
    d,
    title: title?.trim() || "無題",
    updatedAt,
    content,
    imageUrl,
    tipKey: d === undefined ? undefined : keccak256(stringToBytes(address)),
    tipRecipient: v.is(tipAddress, recipient) ? recipient : undefined,
    // 送金先の変更で、元のタグを保ったまま署名し直すために使う。
    event,
  };
}

function compareArticles(a: Article, b: Article) {
  return b.updatedAt.getTime() - a.updatedAt.getTime() || a.id.localeCompare(b.id);
}

export function mergeArticle(articles: Article[], event: Event) {
  const article = toArticle(event);
  if (!article) return articles;
  const previous = articles.find(({ address }) => address === article.address);
  if (previous && compareArticles(previous, article) <= 0) return articles;
  if (
    !previous &&
    articles.length >= articleListFilter.limit &&
    compareArticles(articles[articles.length - 1], article) <= 0
  )
    return articles;
  return [...articles.filter(({ address }) => address !== article.address), article]
    .sort(compareArticles)
    .slice(0, articleListFilter.limit);
}

export async function getArticle(relayUrl: string, address: string) {
  const match = articleAddress.exec(address);
  if (!match && !eventId.test(address)) return;
  const target = match ? { authors: [match[1]], "#d": [match[2]] } : { ids: [address] };
  const events = await fetchEvents(relayUrl, { kinds: [LongFormArticle], ...target, limit: 1 });
  // #d は複数の d タグのどれにも一致するため、一覧と同じく先頭の値で判定する。
  return sortEvents(events)
    .map(toArticle)
    .find((article) => article?.address === address);
}
