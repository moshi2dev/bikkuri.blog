import { Marked } from "marked";
import { articleUrl } from "./articleMarkup";

function escapeText(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

const markdown = new Marked({
  breaks: true,
  renderer: {
    html: ({ text }) => escapeText(text),
    image: ({ text }) => escapeText(text),
    link({ href, tokens }) {
      const label = this.parser.parseInline(tokens);
      const url = articleUrl(href);
      if (!url) return label;
      return `<a href="${escapeText(url).replaceAll('"', "&quot;")}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    },
  },
});

export function renderChatMarkdown(text: string) {
  return markdown.parse(text, { async: false });
}
