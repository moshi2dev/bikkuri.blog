import createDOMPurify from "dompurify";
import { Marked } from "marked";
import { messageSegments, type Citation } from "./citations";

const markdown = new Marked({
  renderer: {
    html: ({ text }) => text.replaceAll("<", "&lt;"),
    image: ({ text }) => text,
  },
});
const purifier = createDOMPurify(window);
purifier.addHook("afterSanitizeAttributes", (node) => {
  if (node.tagName === "A") {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer");
  }
});

export function renderReply(content: string, citations?: Citation[]) {
  const source = messageSegments(content, citations)
    .map(({ text, url, title }) => {
      if (!url) return text;
      const label = text.replace(/[\\[\]]/g, "\\$&");
      return `[${label}](<${url.replaceAll(">", "%3E")}> "${title?.replaceAll('"', "&quot;") ?? ""}")`;
    })
    .join("");
  return purifier.sanitize(markdown.parse(source, { async: false }), {
    ALLOWED_TAGS:
      "a p br h1 h2 h3 h4 h5 h6 ol ul li strong em del blockquote pre code hr table thead tbody th tr td".split(
        " ",
      ),
    ALLOWED_ATTR: ["href", "title", "start"],
    ALLOWED_URI_REGEXP: /^https?:\/\//i,
  });
}
