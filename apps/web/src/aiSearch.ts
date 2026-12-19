import * as v from "valibot";
import { complete } from "./aiSakura";
import type { WebEnv } from "./env";

const results = v.object({
  items: v.array(
    v.object({
      url: v.string(),
      title: v.optional(v.string(), ""),
      description: v.optional(v.string(), ""),
    }),
  ),
});
type Source = v.InferOutput<typeof results>["items"][number];

export async function search(env: WebEnv["Bindings"], model: string, prompt: string) {
  // 検索サービスには会話や記事本文を送らず、さくら AI で抽出した検索語だけを渡す。
  const query = await complete(
    env,
    model,
    `次の依頼の調査に必要な検索語を一行、80 文字以内で返してください。説明や個人情報を含めないでください。\n${prompt}`,
  );
  if (query.length > 160 || /[\r\n]/.test(query)) throw new Error("WEB_SEARCH_FAILED");
  const response = await env.AI.websearch({
    gatewayId: env.AI_GATEWAY_ID,
    provider: "ceramic",
    query,
    limit: 5,
  });
  if (!response.ok) throw new Error("WEB_SEARCH_FAILED");
  return v.parse(results, await response.json()).items.flatMap(({ url, title, description }) => {
    if (!URL.canParse(url)) return [];
    const parsed = new URL(url);
    if (!["https:", "http:"].includes(parsed.protocol) || parsed.username || parsed.password)
      return [];
    return [
      { url: parsed.href, title: title.slice(0, 200), description: description.slice(0, 1000) },
    ];
  });
}

// 検索候補のうち、実際に出力された URL だけを出典欄に載せる。
export function citations(text: string, sources: Source[]) {
  const titles = new Map(sources.map(({ url, title }) => [url, title]));
  const links = [];
  for (const match of text.matchAll(/https?:\/\/[^\s<>"'\\\])、。]+/g)) {
    const url = match[0].replaceAll("&amp;", "&");
    const title = titles.get(url);
    if (title === undefined) continue;
    links.push({ url, title, startIndex: match.index, endIndex: match.index + match[0].length });
    titles.delete(url);
  }
  return links;
}
