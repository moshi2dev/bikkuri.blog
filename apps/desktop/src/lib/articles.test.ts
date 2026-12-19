import { expect, test, vi } from "vite-plus/test";
import { articleListFilter, getArticle, mergeArticle, type Article } from "./articles";
import type { Event } from "nostr-tools/pure";
import { fetchEvents } from "./nostr";

vi.mock("./nostr", () => ({ fetchEvents: vi.fn() }));

const relayUrl = "wss://relay.example.com/";
const pubkey = "a".repeat(64);
const recipient = "0x3333333333333333333333333333333333333333";
const articleList = (events: Event[]) => events.reduce(mergeArticle, [] as Article[]);

test("記事ごとに署名対象のタグからびっくりバンの送金先を取得する", async () => {
  const first = post(1);
  const second = post(2);
  const other = "0x4444444444444444444444444444444444444444";
  first.tags.push(["jpyc-recipient", recipient]);
  second.tags.push(["jpyc-recipient", other]);
  vi.mocked(fetchEvents).mockResolvedValueOnce([first]);
  expect(articleList([first, second]).map((a) => a.tipRecipient)).toEqual([other, recipient]);
  expect((await getArticle(relayUrl, `30023:${pubkey}:1`))?.tipRecipient).toBe(recipient);
});

test("送金先がない、不正、または複数ある記事は送金先なしで表示する", () => {
  const cases = [
    [],
    [["jpyc-recipient"]],
    [["jpyc-recipient", "0x1234"]],
    [["jpyc-recipient", `0x${"0".repeat(40)}`]],
    [["jpyc-recipient", recipient, "extra"]],
    [
      ["jpyc-recipient", recipient],
      ["jpyc-recipient", "other"],
    ],
  ];
  const articles = articleList(cases.map((tags, i) => ({ ...post(i), tags })));
  expect(articles).toHaveLength(cases.length);
  for (const article of articles) expect(article.tipRecipient).toBeUndefined();
});

test("画像タグからHTTPまたはHTTPSのOGP画像だけを取得する", () => {
  const withImage = post(2);
  withImage.tags.push(
    ["image", "not a URL"],
    ["image", "file:///private.png"],
    ["image", "https://example.com/cover.png"],
  );
  const withoutImage = post(1);
  withoutImage.tags.push(["image", "https://user:password@example.com/cover.png"]);
  const articles = articleList([withImage, withoutImage]);
  expect(articles.map(({ imageUrl }) => imageUrl)).toEqual([
    "https://example.com/cover.png",
    undefined,
  ]);
});

function post(i: number) {
  return {
    id: String(i),
    pubkey,
    kind: 30023,
    created_at: i,
    tags: [["d", String(i)]],
    content: `本文${i}`,
    sig: "",
  };
}

test("長文記事を更新日時の降順ですべて保持する", () => {
  const posts = Array.from({ length: 12 }, (_, i) => post(i));
  posts[11].tags.push(["title", " 新着 "]);
  const articles = articleList(posts);
  expect(articleListFilter).toEqual({ kinds: [30023] });
  expect(articles.map((a) => a.id)).toEqual([
    "11",
    "10",
    "9",
    "8",
    "7",
    "6",
    "5",
    "4",
    "3",
    "2",
    "1",
    "0",
  ]);
  expect(articles[0]).toMatchObject({
    title: "新着",
    pubkey,
    address: `30023:${pubkey}:11`,
    d: "11",
    updatedAt: new Date(11000),
    content: "本文11",
  });
  expect(articles[1].title).toBe("無題");
});

test("空白だけのタイトルは無題とし、識別子と本文の空白は保持する", () => {
  const tags = [
    ["title", "  "],
    ["d", " post "],
  ];
  const [article] = articleList([{ ...post(1), tags, content: " 本文 " }]);
  expect(article).toMatchObject({ title: "無題", d: " post ", content: " 本文 " });
});

test("日時を表示できない記事だけを除外する", () => {
  const articles = articleList([post(Number.MAX_SAFE_INTEGER), post(1)]);
  expect(articles.map((article) => article.id)).toEqual(["1"]);
});

test("著者と d タグを指定し、編集で ID が変わった記事の最新版を取得する", async () => {
  const d = " post:記事/1 ";
  const tags = [["d", d]];
  const original = { ...post(1), tags };
  const edited = { ...post(2), tags: [...tags, ["title", "更新後"]], content: "1 行目\n  2 行目" };
  vi.mocked(fetchEvents).mockResolvedValueOnce([original, edited]);

  const article = await getArticle(relayUrl, `30023:${pubkey}:${d}`);
  expect(fetchEvents).toHaveBeenCalledWith(relayUrl, {
    kinds: [30023],
    authors: [pubkey],
    "#d": [d],
    limit: 1,
  });
  expect(article).toMatchObject({ id: "2", title: "更新後", content: "1 行目\n  2 行目" });
});

test("d タグがない記事はイベント ID で取得する", async () => {
  const id = "b".repeat(64);
  vi.mocked(fetchEvents).mockResolvedValueOnce([{ ...post(1), id, tags: [] }]);
  const article = await getArticle(relayUrl, id);
  expect(fetchEvents).toHaveBeenCalledWith(relayUrl, { kinds: [30023], ids: [id], limit: 1 });
  expect(article?.content).toBe("本文1");
  expect(article?.tipKey).toBeUndefined();
});

test("2 番目の d タグだけが一致する別の記事は表示しない", async () => {
  const other = {
    ...post(2),
    tags: [
      ["d", "other"],
      ["d", "target"],
    ],
  };
  vi.mocked(fetchEvents).mockResolvedValueOnce([other]);
  const article = await getArticle(relayUrl, `30023:${pubkey}:target`);
  expect(article).toBeUndefined();
});

test("空の d タグも指定し、記事が見つからない場合と取得失敗を区別する", async () => {
  const target = `30023:${pubkey}:`;
  vi.mocked(fetchEvents).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("timeout"));

  await expect(getArticle(relayUrl, target)).resolves.toBeUndefined();
  expect(fetchEvents).toHaveBeenCalledWith(relayUrl, {
    kinds: [30023],
    authors: [pubkey],
    "#d": [""],
    limit: 1,
  });
  await expect(getArticle(relayUrl, target)).rejects.toThrow("timeout");
});

test("記事のアドレスでもイベント ID でもない場合はリレーに問い合わせない", async () => {
  vi.mocked(fetchEvents).mockClear();
  await expect(getArticle(relayUrl, "invalid")).resolves.toBeUndefined();
  await expect(getArticle(relayUrl, `1:${pubkey}:other`)).resolves.toBeUndefined();
  expect(fetchEvents).not.toHaveBeenCalled();
});

test("一覧では同じ記事の最新版を残し、編集してもびっくりバンのキーは変わらない", () => {
  const tags = [["d", " post:記事/1 "]];
  const [original] = articleList([{ ...post(1), tags }]);
  const [empty, otherPost, otherAuthor, edited] = [
    { ...post(2), tags },
    { ...post(3), tags, pubkey: "b".repeat(64) },
    post(4),
    { ...post(5), tags: [["d", ""]] },
    { ...post(1), tags },
  ].reduce(mergeArticle, [original]);
  expect(edited.id).toBe("2");
  expect(original.tipKey).toBe(
    "0xe8a60af27cf98a56be43ec68aeda099ee3864ef46f5f839f2d0bb2078921671c",
  );
  expect(edited.tipKey).toBe(original.tipKey);
  expect(otherPost.tipKey).not.toBe(original.tipKey);
  expect(otherAuthor.tipKey).not.toBe(original.tipKey);
  expect(empty.tipKey).toBeDefined();
});
