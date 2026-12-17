import { expect, test, vi } from "vite-plus/test";
import { listArticles } from "./articles";
import { fetchEvents } from "./nostr";

vi.mock("./nostr", () => ({ fetchEvents: vi.fn() }));

const relayUrl = "wss://relay.example.com/";

function post(i: number) {
  return {
    id: String(i),
    pubkey: "alice",
    kind: 30023,
    created_at: i,
    tags: [["d", String(i)]],
    content: `本文${i}`,
    sig: "",
  };
}

test("長文記事を更新日時の降順で最大 10 件取得し、本文を保持する", async () => {
  const posts = Array.from({ length: 12 }, (_, i) => post(i));
  posts[11].tags.push(["title", " 新着 "]);
  vi.mocked(fetchEvents).mockResolvedValueOnce(posts);

  const articles = await listArticles(relayUrl);
  expect(fetchEvents).toHaveBeenCalledWith(relayUrl, { kinds: [30023], limit: 10 });
  expect(articles.map((a) => a.id)).toEqual(["11", "10", "9", "8", "7", "6", "5", "4", "3", "2"]);
  expect(articles[0]).toMatchObject({
    title: "新着",
    pubkey: "alice",
    d: "11",
    updatedAt: new Date(11000),
    content: "本文11",
  });
  expect(articles[1].title).toBe("無題");
});

test("空白だけのタイトルは無題とし、識別子と本文の空白は保持する", async () => {
  const tags = [
    ["title", "  "],
    ["d", " post "],
  ];
  vi.mocked(fetchEvents).mockResolvedValueOnce([{ ...post(1), tags, content: " 本文 " }]);

  const [article] = await listArticles(relayUrl);
  expect(article).toMatchObject({ title: "無題", d: " post ", content: " 本文 " });
});

test("日時を表示できない記事だけを除外する", async () => {
  vi.mocked(fetchEvents).mockResolvedValueOnce([post(Number.MAX_SAFE_INTEGER), post(1)]);
  const articles = await listArticles(relayUrl);
  expect(articles.map((article) => article.id)).toEqual(["1"]);
});
