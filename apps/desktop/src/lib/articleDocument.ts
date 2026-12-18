import type { Citation } from "./citations";

export type ArticleDocument = { html: string; css: string };

export type ArticleChatMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; preview: string; citations?: Citation[] };

export function parseArticleDocument(text: string): ArticleDocument | undefined {
  if (text.length > 48_000) return;

  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return;
  }

  if (
    typeof value !== "object" ||
    value === null ||
    !("html" in value) ||
    !("css" in value) ||
    typeof value.html !== "string" ||
    typeof value.css !== "string" ||
    !value.html.trim() ||
    !value.css.trim()
  ) {
    return;
  }
  return { html: value.html, css: value.css };
}
