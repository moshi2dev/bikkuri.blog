import DOMPurify from "dompurify";
import scrollbarStyles from "../styles/scrollbar.css?inline";
import type { ArticleBlock } from "./articleDocument";
import { articleTextParts, articleUrl } from "./articleMarkup";

function protectLink(link: HTMLAnchorElement, href: string) {
  link.href = href;
  // WKWebView では sandbox 内のクリックを JS で拾えないため、遷移を Tauri 側で受け取る。
  link.target = "__BIKKURI_NATIVE_LINKS__" in window ? "_self" : "_blank";
  link.rel = "noopener noreferrer";
}

function prepareArticle(root: Element) {
  for (const element of root.querySelectorAll("[href]")) {
    const href = articleUrl(element.getAttribute("href") ?? "");
    if (element instanceof HTMLAnchorElement && href) protectLink(element, href);
    else element.removeAttribute("href");
  }
  for (const image of root.querySelectorAll("img")) {
    const src = articleUrl(image.getAttribute("src") ?? "", true);
    if (!src) {
      image.remove();
      continue;
    }
    image.src = src;
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
  }
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (
      node instanceof Text &&
      node.data.includes("[") &&
      !node.parentElement?.closest("a,pre,code,svg")
    )
      textNodes.push(node);
  }
  for (const node of textNodes) {
    const parts = articleTextParts(node.data);
    if (!parts.some((part) => part.href)) continue;
    node.replaceWith(
      ...parts.map(({ text, href }) => {
        if (!href) return text;
        const link = root.ownerDocument.createElement("a");
        protectLink(link, href);
        link.textContent = text;
        return link;
      }),
    );
  }
}

export function sanitizeArticleBlock(html: string): ArticleBlock | undefined {
  const fragment = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS:
      "article section header footer aside div span figure figcaption p br h1 h2 h3 h4 h5 h6 ol ul li dl dt dd strong em mark blockquote pre code hr table caption thead tbody tfoot tr th td time a img svg g path circle ellipse rect line polyline polygon text title desc".split(
        " ",
      ),
    ALLOWED_ATTR:
      "class id lang dir colspan rowspan scope datetime href src alt width height viewbox fill stroke stroke-width d x y x1 x2 y1 y2 cx cy r rx ry points transform font-size text-anchor aria-label role".split(
        " ",
      ),
    ALLOW_DATA_ATTR: false,
  });
  const root = fragment?.firstElementChild;
  if (fragment?.childElementCount !== 1 || !root?.matches("header, section, figure, aside, footer"))
    return;
  prepareArticle(root);
  return { html: root.outerHTML, text: root.textContent ?? "" };
}

export const articleFrame = `<!doctype html><html lang="ja"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;overflow-wrap:anywhere;font-family:system-ui,sans-serif}img,svg{max-width:100%;height:auto}pre{box-sizing:border-box;max-width:100%;overflow-x:auto;white-space:pre-wrap;overflow-wrap:anywhere}</style>
<style id="article-style"></style>
<style>
${scrollbarStyles}
@media (prefers-reduced-motion:no-preference) {
  body > article > * { animation: bikkuri-assemble 420ms cubic-bezier(.18,.8,.3,1) both; }
  @keyframes bikkuri-assemble {
    from { opacity: 0; transform: translateY(14px) scale(.98); }
    to { opacity: 1; }
  }
}
</style>
</head><body><article id="article-content"></article>
<section id="article-progress" role="status" aria-label="記事を生成中">
<template shadowrootmode="open">
<style>
:host{display:block;box-sizing:border-box;max-width:52rem;margin:auto;padding:clamp(1rem,5vw,2rem);color:#626079;font-family:system-ui,sans-serif}
div{display:grid;grid-template-columns:2fr 1fr;gap:.65rem;margin-top:.8rem}
span{position:relative;overflow:hidden;display:block;height:1rem;border-radius:.25rem;background:#e5e2ef}
span:nth-child(-n+2){height:2.35rem}
@media (prefers-reduced-motion:no-preference){
  span::after{content:"";position:absolute;inset:0;background:linear-gradient(95deg,transparent,#f6f3fa,transparent);animation:bikkuri-shimmer 1.4s linear infinite;transform:translateX(-105%)}
  span:nth-child(even)::after{animation-delay:.18s}
  @keyframes bikkuri-shimmer{to{transform:translateX(105%)}}
}
</style>
<strong>記事を生成中…</strong>
<div aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span></div>
</template>
</section></body></html>`;
