import { expect, test, vi } from "vite-plus/test";
import { listArticles } from "./articles";
import { fetchEvents } from "./nostr";

vi.mock("./nostr", () => ({ fetchEvents: vi.fn() }));

test("長文記事を更新日時の降順で最大 10 件取得し、本文を保持する", async () => {
  const relayUrl = "wss://relay.example.com/";
  const posts = Array.from({ length: 12 }, (_, i) => {
    const tags = [["d", String(i)]];
    if (i === 11) tags.push(["title", " 新着 "]);
    return {
      id: String(i),
      pubkey: "alice",
      kind: 30023,
      created_at: i,
      tags,
      content: `本文${i}`,
      sig: "",
    };
  });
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
