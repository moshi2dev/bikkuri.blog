import { useWebSocketImplementation } from "nostr-tools/pool";
import { finalizeEvent, generateSecretKey } from "nostr-tools/pure";
import { afterEach, expect, test, vi } from "vite-plus/test";

const relayUrl = "wss://relay.example.com/";

// 通信だけを置き換え、フィルターの照合や署名検証には nostr-tools を使う。
async function setup() {
  const sent: unknown[][] = [];
  const respond = vi.fn<(id: string) => unknown[][]>(() => []);
  const connect = vi.fn();
  class Socket {
    onopen!: () => void;
    onmessage!: (message: { data: string }) => void;

    constructor(url: string) {
      connect(url);
      queueMicrotask(() => this.onopen());
    }

    send(data: string) {
      const message = JSON.parse(data);
      sent.push(message);
      if (message[0] !== "REQ") return;
      for (const reply of respond(message[1])) this.onmessage({ data: JSON.stringify(reply) });
    }
  }
  vi.resetModules();
  useWebSocketImplementation(Socket);
  const { listArticles } = await import("./articles");
  vi.useFakeTimers();
  return { listArticles, respond, sent, connect };
}

afterEach(() => {
  vi.useRealTimers();
  useWebSocketImplementation(WebSocket);
});

test("長文記事を更新日時の降順で最大 10 件取得し、本文を保持する", async () => {
  const { listArticles, respond, sent } = await setup();
  const key = generateSecretKey();
  const posts = Array.from({ length: 12 }, (_, i) => {
    const tags = [["d", String(i)]];
    if (i === 11) tags.push(["title", " 新着 "]);
    return finalizeEvent({ kind: 30023, created_at: i, tags, content: `本文${i}` }, key);
  });
  respond.mockImplementation((id) => [
    ["EVENT", id, { ...posts[0], created_at: 123 }],
    ...posts.map((post) => ["EVENT", id, post]),
    ["EOSE", id],
  ]);

  const articles = await listArticles(relayUrl);
  expect(sent[0]).toEqual(["REQ", expect.any(String), { kinds: [30023], limit: 10 }]);
  expect(articles.map((a) => a.id)).toEqual(
    posts
      .slice(2)
      .reverse()
      .map((p) => p.id),
  );
  expect(articles[0]).toMatchObject({
    title: "新着",
    pubkey: posts[11].pubkey,
    d: "11",
    updatedAt: new Date(11000),
    content: "本文11",
  });
  expect(articles[1].title).toBe("無題");
});

test("0 件でも EOSE で購読を解除し、更新時は同じ接続で再取得する", async () => {
  const { listArticles, respond, sent, connect } = await setup();
  respond.mockImplementation((id) => [["EOSE", id]]);
  await expect(listArticles(relayUrl)).resolves.toEqual([]);
  await expect(listArticles(relayUrl)).resolves.toEqual([]);
  expect(connect).toHaveBeenCalledTimes(1);
  expect(sent.map(([type]) => type)).toEqual(["REQ", "CLOSE", "REQ", "CLOSE"]);
  expect(sent[1][1]).toBe(sent[0][1]);
  expect(sent[3][1]).toBe(sent[2][1]);
});

test("リレー URL を変更すると指定した接続先に切り替わる", async () => {
  const { listArticles, respond, connect } = await setup();
  respond.mockImplementation((id) => [["EOSE", id]]);
  const localUrl = "ws://127.0.0.1:8080/";
  await listArticles(localUrl);
  await listArticles(relayUrl);
  expect(connect.mock.calls).toEqual([[localUrl], [relayUrl]]);
});

test("WebSocket 以外の URL には接続しない", async () => {
  const { listArticles, connect } = await setup();
  await expect(listArticles("https://relay.example.com/")).rejects.toThrow("Invalid relay URL");
  expect(connect).not.toHaveBeenCalled();
});

test("リレーが購読を拒否したときは 0 件と区別する", async () => {
  const { listArticles, respond } = await setup();
  respond.mockImplementation((id) => [["CLOSED", id, "error: query failed"]]);
  await expect(listArticles(relayUrl)).rejects.toThrow("error: query failed");
});

test("EOSE が届かなければ時間切れで購読を解除して失敗する", async () => {
  const { listArticles, sent } = await setup();
  const result = expect(listArticles(relayUrl)).rejects.toThrow("timeout");
  await vi.advanceTimersByTimeAsync(10_000);
  await result;
  expect(sent.map(([type]) => type)).toEqual(["REQ", "CLOSE"]);
});
