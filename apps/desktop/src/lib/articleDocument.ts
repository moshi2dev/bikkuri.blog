import type { Citation } from "./citations";

export type ArticleBlock = { html: string; text: string };
export type GeneratedArticle = { css: string; blocks: ArticleBlock[]; citations: Citation[] };
type ArticlePiece = { css: string } | { html: string };

export function articleStream(accept: (piece: ArticlePiece) => void) {
  let pending = "";
  let length = 0;
  let hasStyle = false;

  function parse(line: string) {
    if (!line.trim()) return;
    const piece: unknown = JSON.parse(line);
    if (typeof piece === "object" && piece !== null) {
      if (!hasStyle && "css" in piece && typeof piece.css === "string" && piece.css.trim()) {
        hasStyle = true;
        accept({ css: piece.css });
        return;
      }
      if (hasStyle && "html" in piece && typeof piece.html === "string" && piece.html.trim()) {
        accept({ html: piece.html });
        return;
      }
    }
    throw new Error("Invalid article piece");
  }

  return {
    push(delta: string) {
      length += delta.length;
      if (length > 48_000) throw new Error("Article too long");
      const lines = (pending + delta).split("\n");
      pending = lines.pop() ?? "";
      lines.forEach(parse);
    },
    finish() {
      parse(pending);
      if (!hasStyle) throw new Error("Missing article stylesheet");
    },
  };
}
