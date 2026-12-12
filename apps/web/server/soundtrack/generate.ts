import { isBlock, type Article, type Block } from "../../src/soundtrack/article";
import { runPrompt } from "../chatgpt/responses";

export type Ask = (prompt: string, delta?: (text: string) => void) => Promise<string>;
export type ArticleEvent = { type: "title"; title: string } | { type: "block"; block: Block };

export function askChatGpt(model: string, signal?: AbortSignal): Ask {
  return (prompt, delta) => runPrompt(model, [{ role: "user", content: prompt }], delta, signal);
}

export class InvalidArticleError extends Error {}

export async function generateArticle(
  topic: string,
  ask: Ask,
  publish: (event: ArticleEvent) => void,
) {
  const article: Article = { title: "", blocks: [] };
  let queries: string[] | undefined;
  let remainder = "";

  function consume(line: string) {
    if (!line.trim()) return;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw new InvalidArticleError("ChatGPT did not return a JSON line");
    }
    if (typeof value !== "object" || value === null || queries) throw new InvalidArticleError();
    if (
      !article.title &&
      "title" in value &&
      typeof value.title === "string" &&
      value.title.trim()
    ) {
      article.title = value.title;
      publish({ type: "title", title: value.title });
    } else if (article.title && isBlock(value)) {
      article.blocks.push(value);
      publish({ type: "block", block: value });
    } else if (
      article.blocks.length &&
      "musicQueries" in value &&
      Array.isArray(value.musicQueries)
    ) {
      const terms: unknown[] = value.musicQueries;
      if (
        !terms.length ||
        terms.length > 8 ||
        !terms.every(
          (term): term is string =>
            typeof term === "string" && term.trim().length > 0 && term.length <= 150,
        )
      )
        throw new InvalidArticleError("Invalid osu! search queries");
      queries = [...new Set(terms.map((term) => term.trim()))];
    } else {
      throw new InvalidArticleError("Invalid article block");
    }
  }

  await ask(
    'Write a Japanese blog article fulfilling the supplied topic. Output NDJSON, exactly one complete JSON object per line, no code fences. First line {"title":"..."}, then article blocks {"kind":"heading","text":"..."}, {"kind":"paragraph","text":"..."} or {"kind":"list","items":["..."]}. Last line {"musicQueries":["...", "..."]}: 1 to 8 distinct searches for osu! beatmaps, prioritizing actual song titles or artists related to the article. For pp articles use related known song titles rather than the term pp alone. Do not present unverified scores as measured facts.\n' +
      JSON.stringify({ topic }),
    (delta) => {
      const lines = (remainder + delta).split("\n");
      remainder = lines.pop() ?? "";
      lines.forEach(consume);
    },
  );
  consume(remainder);
  if (!queries) throw new InvalidArticleError("Incomplete article");
  return { article, queries };
}
