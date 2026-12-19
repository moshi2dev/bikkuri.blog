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

function query() {
  return Response.json({ choices: [{ finish_reason: "stop", message: { content: "桜 名所" } }] });
}

test("記事は検索語だけを送信し、本文で引用した URL だけを出典に返す", async () => {
  const url = "https://example.org/park";
  websearch.mockResolvedValueOnce(
    Response.json({
      items: [
        { url, title: "桜", description: "公園の解説" },
        { url: "https://example.org/other" },
        { url: "javascript:alert(1)" },
      ],
    }),
  );
  upstream
    .mockResolvedValueOnce(query())
    .mockResolvedValueOnce(
      stream(JSON.stringify({ html: `<section><a href="${url}">公園</a></section>` })),
    );
  const result = await (await post({ ...input, article: true })).text();
  expect(websearch).toHaveBeenCalledWith({
    gatewayId: "test",
    provider: "ceramic",
    query: "桜 名所",
    limit: 5,
  });
  const { messages } = JSON.parse(upstream.mock.calls[1][1]?.body as string);
  expect(articleInstructions).toContain("NDJSON");
  expect(messages[0].content).toContain(articleInstructions);
  expect(messages[1].content).toContain("公園の解説");
  expect(messages[1].content).not.toContain("javascript:");
  expect(result).toContain(`"citations":[{"url":"${url}","title":"桜"`);
  expect(result).not.toContain("other");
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
