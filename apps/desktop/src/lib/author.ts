import { invoke } from "@tauri-apps/api/core";
import { EventDeletion, LongFormArticle } from "nostr-tools/kinds";
import {
  finalizeEvent,
  generateSecretKey,
  getPublicKey,
  verifyEvent,
  type Event,
} from "nostr-tools/pure";
import * as v from "valibot";
import { ERROR_CODES } from "./errors";
import { connectRelay } from "./nostr";
import { isWeb } from "./platform";
import { tipAddress } from "./tip";

function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withSigningKey<T>(use: (secret: Uint8Array) => T) {
  let db: IDBDatabase | undefined;
  try {
    const open = indexedDB.open("bikkuri.nostr", 1);
    // 初回に複数タブから開いても、鍵は一度だけ作成し、保存の完了後に読み出す。
    open.onupgradeneeded = () => {
      open.result.createObjectStore("keys").add(generateSecretKey(), "author");
    };
    db = await result(open);
    const secret: unknown = await result(db.transaction("keys").objectStore("keys").get("author"));
    if (!(secret instanceof Uint8Array) || secret.length !== 32) throw new Error();
    return use(secret);
  } catch {
    throw new Error(ERROR_CODES.ARTICLE_KEY_FAILED);
  } finally {
    db?.close();
  }
}

export function nostrPubkey() {
  return isWeb ? withSigningKey(getPublicKey) : invoke<string>("get_nostr_pubkey");
}

export async function publishArticle(post: {
  relayUrl: string;
  title: string;
  content: string;
  tipRecipient?: string;
}) {
  if (!isWeb) return invoke<string>("publish_article", post);
  const { relayUrl, title, content, tipRecipient } = post;
  if (!title.trim() || !content.trim()) throw new Error(ERROR_CODES.INVALID_ARTICLE);
  const identifier = crypto.randomUUID();
  const tags = [
    ["d", identifier],
    ["title", title.trim()],
  ];
  if (tipRecipient !== undefined) {
    if (!v.is(tipAddress, tipRecipient)) throw new Error(ERROR_CODES.INVALID_TIP_RECIPIENT);
    tags.push(["jpyc-recipient", tipRecipient]);
  }
  const event = await withSigningKey((secret) =>
    finalizeEvent(
      { kind: LongFormArticle, created_at: Math.floor(Date.now() / 1000), tags, content },
      secret,
    ),
  );
  try {
    const relay = await connectRelay(relayUrl);
    await relay.publish(event);
  } catch {
    throw new Error(ERROR_CODES.ARTICLE_RELAY_FAILED);
  }
  return `${event.kind}:${event.pubkey}:${identifier}`;
}

// リアクティブな値や検証済みフラグを持ち込まないよう、フィールドを写してから署名を検証する。
function verifiedArticle({ id, pubkey, created_at, kind, tags, content, sig }: Event) {
  const article = { id, pubkey, created_at, kind, tags: tags.map((tag) => [...tag]), content, sig };
  const d = article.tags.find(([name]) => name === "d")?.[1];
  if (article.kind !== LongFormArticle || d === undefined || !verifyEvent(article)) {
    throw new Error(ERROR_CODES.INVALID_ARTICLE);
  }
  return { ...article, d };
}

// 記事と同じ鍵のときだけ署名し、リレーに送る。
async function sendAsAuthor(
  relayUrl: string,
  article: Event,
  template: Omit<Parameters<typeof finalizeEvent>[0], "created_at"> & { created_at: number },
) {
  const event = await withSigningKey((secret) =>
    getPublicKey(secret) === article.pubkey ? finalizeEvent(template, secret) : undefined,
  );
  if (!event) throw new Error(ERROR_CODES.INVALID_ARTICLE);
  try {
    const relay = await connectRelay(relayUrl);
    await relay.publish(event);
  } catch {
    throw new Error(ERROR_CODES.ARTICLE_RELAY_FAILED);
  }
}

export async function changeTipRecipient(change: {
  relayUrl: string;
  article: Event;
  tipRecipient?: string;
}) {
  if (!isWeb) return invoke<void>("change_tip_recipient", change);
  const { relayUrl, tipRecipient } = change;
  if (tipRecipient !== undefined && !v.is(tipAddress, tipRecipient)) {
    throw new Error(ERROR_CODES.INVALID_TIP_RECIPIENT);
  }
  const article = verifiedArticle(change.article);
  const tags = article.tags.filter(([name]) => name !== "jpyc-recipient");
  if (tipRecipient !== undefined) tags.push(["jpyc-recipient", tipRecipient]);
  await sendAsAuthor(relayUrl, article, {
    kind: LongFormArticle,
    // リレーが新しい版として置き換えるよう、前の版より後の時刻にする。
    created_at: Math.max(Math.floor(Date.now() / 1000), article.created_at + 1),
    tags,
    content: article.content,
  });
}

export async function deleteArticle(request: { relayUrl: string; article: Event }) {
  if (!isWeb) return invoke<void>("delete_article", request);
  const article = verifiedArticle(request.article);
  await sendAsAuthor(request.relayUrl, article, {
    kind: EventDeletion,
    // リレーは削除リクエストの作成時刻以前の版だけを削除するため、記事より前の時刻にしない。
    created_at: Math.max(Math.floor(Date.now() / 1000), article.created_at),
    tags: [["a", `${article.kind}:${article.pubkey}:${article.d}`]],
    content: "",
  });
}
