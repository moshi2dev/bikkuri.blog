import { isArticle } from "../../src/soundtrack/article";
import { runPrompt } from "../chatgpt/responses";

export type Ask = (prompt: string) => Promise<string>;

export function askChatGpt(model: string): Ask {
  return (prompt) => runPrompt(model, [{ role: "user", content: prompt }]);
}

export class InvalidArticleError extends Error {}

export async function generateArticle(topic: string, ask: Ask) {
  const output = await ask(
    'Write a Japanese blog article fulfilling the topic below. Return a JSON object with title and blocks only. A block is {"kind":"heading","text":"..."}, {"kind":"paragraph","text":"..."}, or {"kind":"list","items":["..."]}. Answer with JSON, not a Markdown fence. Do not present unverified scores or rankings as measured facts.\n' +
      JSON.stringify({ topic }),
  );
  let article: unknown;
  try {
    article = JSON.parse(output);
  } catch {
    throw new InvalidArticleError("ChatGPT did not return JSON");
  }
  if (!isArticle(article)) throw new InvalidArticleError("ChatGPT returned invalid article blocks");
  return article;
}
