import { Lexer } from "marked";

export function articleUrl(value: string, image = false): string | undefined {
  try {
    const url = new URL(value);
    if (url.username || url.password) return;
    if (url.protocol === "https:" || (!image && url.protocol === "http:")) return url.href;
  } catch {
    return;
  }
}

export function articleTextParts(text: string) {
  return Lexer.lexInline(text).map((token) => {
    if (token.type === "link" && typeof token.href === "string" && typeof token.text === "string") {
      const href = articleUrl(token.href);
      if (href) return { text: token.text, href };
    }
    return { text: token.raw };
  });
}
