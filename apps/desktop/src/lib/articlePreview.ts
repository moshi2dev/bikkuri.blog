import DOMPurify from "dompurify";
import type { ArticleDocument } from "./articleDocument";

export function createArticlePreview({ html, css }: ArticleDocument): string | undefined {
  const fragment = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS:
      "article section header footer aside div span figure figcaption p br h1 h2 h3 h4 h5 h6 ol ul li dl dt dd strong em blockquote pre code hr table caption thead tbody tfoot tr th td time".split(
        " ",
      ),
    ALLOWED_ATTR: ["class", "id", "lang", "dir", "colspan", "rowspan", "scope", "datetime"],
    ALLOW_DATA_ATTR: false,
  });
  const root = fragment?.firstElementChild;
  if (fragment?.childElementCount !== 1 || root?.tagName !== "ARTICLE") return;

  const style = css.replace(/<\/style/gi, "\\3c /style");
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;overflow-wrap:anywhere;font-family:system-ui,sans-serif}</style>
<style>${style}</style>
<style>
@media (prefers-reduced-motion:no-preference) {
  body > article > * { animation: bikkuri-assemble 580ms ease-out 280ms both; }
  body > article > :first-child { animation-delay: 60ms; }
  body > article > :nth-child(2) { animation-delay: 160ms; }
  body > article > :nth-child(3) { animation-delay: 240ms; }
  @keyframes bikkuri-assemble {
    from { opacity: 0; transform: translateY(18px); }
    to { opacity: 1; }
  }
}
</style>
</head><body>${root.outerHTML}</body></html>`;
}
