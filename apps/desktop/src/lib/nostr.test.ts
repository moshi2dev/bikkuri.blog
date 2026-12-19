import { useWebSocketImplementation } from "nostr-tools/pool";
import { finalizeEvent, generateSecretKey } from "nostr-tools/pure";
import { afterEach, expect, test, vi } from "vite-plus/test";

const relayUrl = "wss://relay.example.com/";
const filter = { kinds: [1] };

// 通信だけを置き換え、フィルターの照合や署名検証には nostr-tools を使う。
async function setup() {
  const sent: unknown[][] = [];
  const respond = vi.fn<(id: string) => unknown[][]>(() => []);
  const connect = vi.fn();
  let emit = (_message: unknown[]) => {};
  class Socket {
    onopen!: () => void;
    onmessage!: (message: { data: string }) => void;

    constructor(url: string) {
      emit = (message) => this.onmessage({ data: JSON.stringify(message) });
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
  const { connectRelay, fetchEvents, subscribeEvents } = await import("./nostr");
  vi.useFakeTimers();
  return {
    connectRelay,
    fetchEvents,
    subscribeEvents,
    respond,
    sent,
    connect,
    emit: (message: unknown[]) => emit(message),
  };
}

afterEach(() => {
  vi.useRealTimers();
  useWebSocketImplementation(WebSocket);
});

test("初回取得の完了後も新着を受け取り、購読を解除できる", async () => {
  const { subscribeEvents, respond, emit, sent } = await setup();
  const controller = new AbortController();
  const onevent = vi.fn();
  const oneose = vi.fn();
  const event = finalizeEvent(
    { kind: 1, created_at: 1, tags: [], content: "新着" },
    generateSecretKey(),
  );
  respond.mockImplementation((id) => [["EOSE", id]]);

  await subscribeEvents(relayUrl, filter, controller.signal, { onevent, oneose, onclose: vi.fn() });
  await vi.advanceTimersByTimeAsync(1);
  expect(oneose).toHaveBeenCalledTimes(1);
  const [, id] = sent[0];
  emit(["EVENT", id, event]);
  await vi.advanceTimersByTimeAsync(1);
  expect(onevent).toHaveBeenCalledWith(expect.objectContaining({ id: event.id }));

  controller.abort();
  await vi.advanceTimersByTimeAsync(1);
  expect(sent).toEqual([
    ["REQ", id, filter],
    ["CLOSE", id],
  ]);
});

test("フィルターに一致し、署名が正しいイベントだけを返す", async () => {
  const { fetchEvents, respond, sent } = await setup();
  const key = generateSecretKey();
  const note = { kind: 1, created_at: 1, tags: [], content: "本文" };
  const event = finalizeEvent(note, key);
  const other = finalizeEvent({ ...note, kind: 7 }, key);
  respond.mockImplementation((id) => [
    ["EVENT", id, { ...event, content: "改変" }],
    ["EVENT", id, other],
    ["EVENT", id, event],
    ["EOSE", id],
  ]);

  const events = await fetchEvents(relayUrl, filter);
  expect(sent[0]).toEqual(["REQ", expect.any(String), filter]);
  expect(events).toMatchObject([{ id: event.id, content: "本文" }]);
});

test("0 件でも EOSE で購読を解除し、更新時は同じ接続で再取得する", async () => {
  const { fetchEvents, respond, sent, connect } = await setup();
  respond.mockImplementation((id) => [["EOSE", id]]);
  await expect(fetchEvents(relayUrl, filter)).resolves.toEqual([]);
  await expect(fetchEvents(relayUrl, filter)).resolves.toEqual([]);
  expect(connect).toHaveBeenCalledTimes(1);
  expect(sent.map(([type]) => type)).toEqual(["REQ", "CLOSE", "REQ", "CLOSE"]);
  expect(sent[1][1]).toBe(sent[0][1]);
  expect(sent[3][1]).toBe(sent[2][1]);
});

test("接続先の変更だけでは購読せず、一覧取得時に同じ接続を使う", async () => {
  const { connectRelay, fetchEvents, respond, sent, connect } = await setup();
  const relay = await connectRelay("wss://relay.example.com/news/");
  expect(relay.url).toBe("wss://relay.example.com/news");
  expect(sent).toEqual([]);

  respond.mockImplementation((id) => [["EOSE", id]]);
  await fetchEvents(relay.url, filter);
  expect(connect).toHaveBeenCalledTimes(1);
  expect(sent.map(([type]) => type)).toEqual(["REQ", "CLOSE"]);
});

test("リレー URL を変更すると指定した接続先に切り替わる", async () => {
  const { fetchEvents, respond, connect } = await setup();
  respond.mockImplementation((id) => [["EOSE", id]]);
  const localUrl = "ws://127.0.0.1:8080/";
  await fetchEvents(localUrl, filter);
  await fetchEvents(relayUrl, filter);
  expect(connect.mock.calls).toEqual([[localUrl], [relayUrl]]);
});

test("WebSocket 以外の URL には接続しない", async () => {
  const { fetchEvents, connect } = await setup();
  await expect(fetchEvents("https://relay.example.com/", filter)).rejects.toThrow(
    "Invalid relay URL",
  );
  expect(connect).not.toHaveBeenCalled();
});

test("リレーが購読を拒否したときは 0 件と区別する", async () => {
  const { fetchEvents, respond } = await setup();
  respond.mockImplementation((id) => [["CLOSED", id, "error: query failed"]]);
  await expect(fetchEvents(relayUrl, filter)).rejects.toThrow("error: query failed");
});

test("EOSE が届かなければ時間切れで購読を解除して失敗する", async () => {
  const { fetchEvents, sent } = await setup();
  const result = expect(fetchEvents(relayUrl, filter)).rejects.toThrow("timeout");
  await vi.advanceTimersByTimeAsync(10_000);
  await result;
  expect(sent.map(([type]) => type)).toEqual(["REQ", "CLOSE"]);
});
