import { finalizeEvent, generateSecretKey, verifyEvent, type Event } from "nostr-tools/pure";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { changeTipRecipient, deleteArticle, nostrPubkey, publishArticle } from "./author";
import { connectRelay } from "./nostr";

const publish = vi.hoisted(() => vi.fn<(event: Event) => Promise<string>>());
vi.mock("./platform", () => ({ isWeb: true }));
vi.mock("./nostr", () => ({ connectRelay: vi.fn(async () => ({ publish })) }));

const post = { relayUrl: "wss://relay.example.com/", title: " 題名 ", content: "    code\n" };
const tipRecipient = "0x3333333333333333333333333333333333333333";

function mockDatabase({ secret, abort = false }: { secret?: Uint8Array; abort?: boolean } = {}) {
  const store = {
    add(value: Uint8Array) {
      secret = value;
    },
    get() {
      const request = { result: secret, onsuccess: vi.fn() };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
  const db = {
    createObjectStore: () => store,
    transaction: () => ({ objectStore: () => store }),
    close: vi.fn(),
  };
  vi.stubGlobal("indexedDB", {
    open() {
      const request = {
        result: db,
        onupgradeneeded: vi.fn(),
        onsuccess: vi.fn(),
        onerror: vi.fn(),
      };
      queueMicrotask(() => {
        if (!secret) request.onupgradeneeded();
        if (abort) request.onerror();
        else request.onsuccess();
      });
      return request;
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

test("Web の投稿では送金時と同じ鍵で署名し、記事ごとに異なるアドレスを返す", async () => {
  mockDatabase();
  const [pubkey, address] = await Promise.all([nostrPubkey(), publishArticle(post)]);
  const another = await publishArticle({ ...post, tipRecipient });
  expect(connectRelay).toHaveBeenCalledWith(post.relayUrl);
  const [[first], [second]] = publish.mock.calls;
  for (const [event, result] of [
    [first, address],
    [second, another],
  ] as const) {
    // finalizeEvent が付けた検証済みフラグを除いてから署名を検証する。
    expect(verifyEvent(structuredClone(event))).toBe(true);
    expect(event).toMatchObject({ kind: 30023, pubkey, content: post.content });
    expect(result).toBe(`30023:${pubkey}:${event.tags[0][1]}`);
  }
  expect(address).not.toBe(another);
  const tags = [
    ["d", expect.any(String)],
    ["title", "題名"],
  ];
  expect(first.tags).toEqual(tags);
  expect(second.tags).toEqual([...tags, ["jpyc-recipient", tipRecipient]]);
});

test("初回の保存が失敗した場合も保存済みの鍵が不正な場合も投稿しない", async () => {
  mockDatabase({ abort: true });
  await expect(publishArticle(post)).rejects.toThrow("ARTICLE_KEY_FAILED");
  mockDatabase({ secret: new Uint8Array(32) });
  await expect(nostrPubkey()).rejects.toThrow("ARTICLE_KEY_FAILED");
  await expect(publishArticle(post)).rejects.toThrow("ARTICLE_KEY_FAILED");
  expect(connectRelay).not.toHaveBeenCalled();
});

test("空の記事と不正な送金先は署名せず、リレーの拒否も投稿失敗として扱う", async () => {
  await expect(publishArticle({ ...post, title: " " })).rejects.toThrow("INVALID_ARTICLE");
  await expect(publishArticle({ ...post, content: " " })).rejects.toThrow("INVALID_ARTICLE");
  await expect(publishArticle({ ...post, tipRecipient: "0x0" })).rejects.toThrow(
    "INVALID_TIP_RECIPIENT",
  );
  mockDatabase();
  publish.mockRejectedValueOnce(new Error("rejected"));
  await expect(publishArticle(post)).rejects.toThrow("ARTICLE_RELAY_FAILED");
});

test("送金先の変更では、同じタグと本文のまま送金先だけを差し替えた新しい版を送る", async () => {
  mockDatabase();
  await publishArticle({ ...post, tipRecipient });
  const [[article]] = publish.mock.calls;
  const other = "0x4444444444444444444444444444444444444444";
  await changeTipRecipient({ relayUrl: post.relayUrl, article, tipRecipient: other });
  const [, [changed]] = publish.mock.calls;
  expect(verifyEvent(structuredClone(changed))).toBe(true);
  expect(changed).toMatchObject({ kind: 30023, pubkey: article.pubkey, content: post.content });
  expect(changed.created_at).toBeGreaterThan(article.created_at);
  expect(changed.tags).toEqual([article.tags[0], article.tags[1], ["jpyc-recipient", other]]);

  await changeTipRecipient({ relayUrl: post.relayUrl, article: changed });
  const [, , [removed]] = publish.mock.calls;
  expect(removed.tags).toEqual(article.tags.slice(0, 2));
  expect(removed.created_at).toBeGreaterThan(changed.created_at);
});

test("他人の記事、改ざんされた記事、不正な送金先では送金先を変更しない", async () => {
  mockDatabase();
  const others = finalizeEvent(
    { kind: 30023, created_at: 1, tags: [["d", "a"]], content: "本文" },
    generateSecretKey(),
  );
  const change = { relayUrl: post.relayUrl, article: others };
  await expect(changeTipRecipient(change)).rejects.toThrow("INVALID_ARTICLE");
  await expect(
    changeTipRecipient({ ...change, article: { ...others, content: "改ざん" } }),
  ).rejects.toThrow("INVALID_ARTICLE");
  await expect(changeTipRecipient({ ...change, tipRecipient: "0x0" })).rejects.toThrow(
    "INVALID_TIP_RECIPIENT",
  );
  expect(publish).not.toHaveBeenCalled();
});

test("記事の削除では、記事のアドレスを指定した削除リクエストを記事以降の時刻で送る", async () => {
  mockDatabase();
  const address = await publishArticle(post);
  const [[article]] = publish.mock.calls;
  await deleteArticle({ relayUrl: post.relayUrl, article });
  const [, [deletion]] = publish.mock.calls;
  expect(verifyEvent(structuredClone(deletion))).toBe(true);
  expect(deletion).toMatchObject({ kind: 5, pubkey: article.pubkey, content: "" });
  expect(deletion.tags).toEqual([["a", address]]);
  expect(deletion.created_at).toBeGreaterThanOrEqual(article.created_at);

  publish.mockClear();
  // 時刻を変えると署名が合わなくなるため、送金先の変更で未来の版を作る。
  await changeTipRecipient({ relayUrl: post.relayUrl, article });
  const [[changed]] = publish.mock.calls;
  vi.useFakeTimers({ now: (changed.created_at - 30) * 1000 });
  try {
    await deleteArticle({ relayUrl: post.relayUrl, article: changed });
  } finally {
    vi.useRealTimers();
  }
  const [, [later]] = publish.mock.calls;
  expect(later.created_at).toBe(changed.created_at);
});

test("他人の記事や改ざんされた記事は削除しない", async () => {
  mockDatabase();
  const others = finalizeEvent(
    { kind: 30023, created_at: 1, tags: [["d", "a"]], content: "本文" },
    generateSecretKey(),
  );
  await expect(deleteArticle({ relayUrl: post.relayUrl, article: others })).rejects.toThrow(
    "INVALID_ARTICLE",
  );
  await expect(
    deleteArticle({ relayUrl: post.relayUrl, article: { ...others, tags: [] } }),
  ).rejects.toThrow("INVALID_ARTICLE");
  expect(publish).not.toHaveBeenCalled();
});
