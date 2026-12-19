import { afterEach, expect, test, vi } from "vite-plus/test";
import articleInstructions from "../../desktop/src-tauri/src/chatgpt/prompts/article.txt";
import questionInstructions from "../../desktop/src-tauri/src/chatgpt/prompts/question.txt";
import { ai } from "./ai";
import { complete } from "./aiSakura";
import type { WebEnv } from "./env";

const model = "gpt-oss-120b";
const messages = [{ role: "user", content: "記事の内容を説明して" }];
const input = { model, article: false, webSearch: false, messages };
const websearch = vi.fn<WebEnv["Bindings"]["AI"]["websearch"]>();
const env = { SAKURA_TOKEN: "secret", AI_GATEWAY_ID: "test", AI: { websearch } };
const upstream = vi.fn<typeof fetch>();

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  vi.useRealTimers();
});

function post(body: unknown) {
  vi.stubGlobal("fetch", upstream);
  return ai.request("/api/prompt", { method: "POST", body: JSON.stringify(body) }, env);
}

function stream(content: string, reason: string | null = "stop") {
  const delta = { content, reasoning: "private" };
  const data = JSON.stringify({ choices: [{ delta, finish_reason: reason }] });
  return new Response(`data: ${data}\r\n\r\ndata: [DONE]\n\n`);
}

test("質問は検索を省略でき、本文だけをストリーミングする", async () => {
  const models = await (await ai.request("/api/models")).json();
  expect(models).toContainEqual({ slug: model, displayName: model });
  upstream.mockResolvedValueOnce(stream("一行目\n二行目"));
  const result = await (await post(input)).text();
  expect(result).toContain("event: delta\ndata: 一行目\ndata: 二行目");
  expect(result).toContain("event: done");
  expect(result).not.toContain("private");
  expect(env.AI.websearch).not.toHaveBeenCalled();
  const [url, init] = upstream.mock.calls[0];
  expect(url).toBe("https://api.ai.sakura.ad.jp/v1/chat/completions");
  expect(init).toMatchObject({ redirect: "manual", headers: { Authorization: "Bearer secret" } });
  expect(JSON.parse(init?.body as string)).toMatchObject({
    model,
    stream: true,
    messages: [{ role: "system", content: questionInstructions }, ...messages],
  });
});

test("モデルと会話を検証し、不正な入力で課金対象の API を呼ばない", async () => {
  for (const data of [
    { model: "other" },
    { messages: [] },
    { messages: Array(41).fill(messages[0]) },
    { messages: [{ role: "system", content: "test" }, ...messages] },
    { messages: [{ role: "user", content: "あ".repeat(12_001) }] },
    { messages: [{ role: "assistant", content: "a".repeat(48_000) }, ...messages] },
  ])
    expect((await post({ ...input, webSearch: true, ...data })).status).toBe(400);
  await expect(complete(env, "other", "選曲")).rejects.toThrow("RESPONSE_MODEL_UNAVAILABLE");
  expect(upstream).not.toHaveBeenCalled();
  expect(env.AI.websearch).not.toHaveBeenCalled();
});

test("さくら側の認証エラーは Keycloak の期限切れと区別し、詳細を隠す", async () => {
  upstream.mockResolvedValueOnce(new Response("secret", { status: 401 }));
  const result = await post(input);
  expect(result.status).toBe(502);
  expect(await result.json()).toEqual({ error: "RESPONSE_SERVICE_UNAVAILABLE" });
});

test("生成の打ち切り、途中切断、空の応答を成功扱いにしない", async () => {
  for (const res of [stream("途中", "length"), stream("途中", null), stream("")]) {
    upstream.mockResolvedValueOnce(res);
    const result = await (await post(input)).text();
    expect(result).toContain("event: error");
    expect(result).not.toContain("event: done");
  }
});

function query(id = "call-1", term = "桜 名所", args = JSON.stringify({ query: term })) {
  const call = { id, type: "function", function: { name: "web_search", arguments: args } };
  const message = { role: "assistant", content: null, tool_calls: [call] };
  return Response.json({ choices: [{ finish_reason: "tool_calls", message }] });
}

function request(index: number) {
  return JSON.parse(upstream.mock.calls[index][1]?.body as string);
}

test("記事は調査の完了前に接続を開き、調査が長引いたら本文の生成に進む", async () => {
  vi.useFakeTimers();
  upstream.mockImplementationOnce(() => new Promise<Response>(() => {}));
  upstream.mockResolvedValueOnce(stream('{"css":"article{}"}\n{"html":"<section>本文</section>"}'));

  const response = await post({ ...input, article: true });
  expect(response.status).toBe(200);
  const result = response.text();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(request(1)).toMatchObject({ stream: true });
  expect(await result).toContain('"searchUnavailable":true');
});

test("記事は検索語だけを送信し、本文で引用した URL だけを出典に返す", async () => {
  const url = "https://example.org/park";
  const description = "あ".repeat(2995) + "公園の解説";
  websearch.mockResolvedValueOnce(
    Response.json({
      items: [
        { url, title: "桜", description: description + "範囲外" },
        { url: "https://example.org/other" },
        { url: "javascript:alert(1)" },
      ],
    }),
  );
  upstream
    .mockResolvedValueOnce(query())
    .mockResolvedValueOnce(
      Response.json({ choices: [{ finish_reason: "stop", message: { content: "調査完了" } }] }),
    )
    .mockResolvedValueOnce(
      stream(JSON.stringify({ html: `<section><a href="${url}">公園</a></section>` })),
    );
  const result = await (await post({ ...input, article: true })).text();
  expect(request(0)).toMatchObject({
    model,
    stream: false,
    tool_choice: "required",
    tools: [{ type: "function", function: { name: "web_search" } }],
  });
  expect(websearch).toHaveBeenCalledTimes(1);
  expect(websearch).toHaveBeenCalledWith({
    gatewayId: "test",
    provider: "exa",
    query: "桜 名所",
    limit: 5,
  });
  const next = request(1);
  expect(next).toMatchObject({ stream: false, tool_choice: "auto" });
  expect(next.messages.slice(-2)).toMatchObject([
    { role: "assistant", tool_calls: [{ id: "call-1" }] },
    { role: "tool", tool_call_id: "call-1", content: expect.stringContaining(description) },
  ]);
  const { messages, stream: streaming, tools } = request(2);
  expect(streaming).toBe(true);
  expect(tools).toBeUndefined();
  expect(articleInstructions).toContain("NDJSON");
  expect(messages[0].content).toContain(articleInstructions);
  expect(messages[1].content).toContain(description);
  expect(messages[1].content).not.toContain("範囲外");
  expect(messages[1].content).not.toContain("javascript:");
  expect(result).toContain(`"citations":[{"url":"${url}","title":"桜"`);
  expect(result).toContain('"searches":[{"query":"桜 名所","resultCount":2}]');
  expect(result).toContain('"searchIncomplete":false');
  expect(result).not.toContain("other");
  expect(result).not.toContain("調査完了");
});

test("検索結果が空なら次の検索を判断でき、資料がないことも本文生成に伝える", async () => {
  websearch.mockResolvedValueOnce(Response.json({ items: [] }));
  upstream
    .mockResolvedValueOnce(query())
    .mockResolvedValueOnce(
      Response.json({ choices: [{ finish_reason: "stop", message: { content: "完了" } }] }),
    )
    .mockResolvedValueOnce(stream("記事"));
  const result = await (await post({ ...input, article: true })).text();
  expect(request(1).messages.at(-1)).toMatchObject({ role: "tool", content: "[]" });
  expect(request(2).messages[0].content).toContain("利用できる検索結果がありません");
  expect(result).toContain('"resultCount":0');
  expect(result).toContain('"searchUnavailable":false');
});

test("検索は 3 回で打ち切り、最初と最後の出典を本文生成に使う", async () => {
  const urls = ["https://example.org/a", "https://example.org/b", "https://example.org/c"];
  for (const [i, url] of urls.entries()) {
    upstream.mockResolvedValueOnce(query(`call-${i}`, `検索語${i}`));
    websearch.mockResolvedValueOnce(Response.json({ items: [{ url, title: `結果${i}` }] }));
  }
  upstream.mockResolvedValueOnce(stream(`${urls[0]} ${urls[2]}`));
  const result = await (await post({ ...input, article: true })).text();
  expect(websearch).toHaveBeenCalledTimes(3);
  expect(upstream).toHaveBeenCalledTimes(4);
  const final = request(3);
  expect(final.tools).toBeUndefined();
  for (const url of urls) expect(final.messages[1].content).toContain(url);
  expect(result).toContain('"title":"結果0"');
  expect(result).toContain('"title":"結果2"');
  expect(result).not.toContain('"title":"結果1"');
});

test.each([
  { reason: "検索語の重複", term: "桜 名所", calls: 1, incomplete: false },
  { reason: "追加検索の失敗", term: "開花時期", calls: 2, incomplete: true },
])("$reason があっても取得済みの資料を使う", async ({ term, calls, incomplete }) => {
  const url = "https://example.org/park";
  websearch
    .mockResolvedValueOnce(Response.json({ items: [{ url, title: "公園" }] }))
    .mockRejectedValueOnce(new Error("private"));
  upstream
    .mockResolvedValueOnce(query())
    .mockResolvedValueOnce(query("call-2", term))
    .mockResolvedValueOnce(stream(url));
  const result = await (await post({ ...input, webSearch: true })).text();
  expect(websearch).toHaveBeenCalledTimes(calls);
  expect(request(2).messages[1].content).toContain(url);
  expect(result).toContain('"title":"公園"');
  expect(result).toContain(`"searchIncomplete":${incomplete}`);
  expect(result).not.toContain("private");
});

test.each([
  "{",
  '{"query":""}',
  '{"query":"会話\\n原文"}',
  JSON.stringify({ query: "a".repeat(161) }),
])("不正な検索引数を Exa に送信しない (%#)", async (args) => {
  upstream.mockResolvedValueOnce(query("call-1", "", args));
  const response = await post({ ...input, webSearch: true });
  expect(response.status).toBe(502);
  expect(websearch).not.toHaveBeenCalled();
});

test("検索障害時、記事は通知付きで生成し、検索を指定した質問は失敗を伝える", async () => {
  websearch.mockRejectedValue(new Error("private"));
  upstream
    .mockResolvedValueOnce(query())
    .mockResolvedValueOnce(stream("記事"))
    .mockResolvedValueOnce(query());
  const article = await (await post({ ...input, article: true })).text();
  expect(article).toContain('"searchUnavailable":true');
  const response = await post({ ...input, webSearch: true });
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ error: "WEB_SEARCH_FAILED" });
  expect(upstream).toHaveBeenCalledTimes(3);
});
