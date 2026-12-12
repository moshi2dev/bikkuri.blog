export type Block =
  | { kind: "heading" | "paragraph"; text: string }
  | { kind: "list"; items: string[] };

export interface Article {
  title: string;
  blocks: Block[];
}

export function articleEndpoint(id: string) {
  return `/api/auth/osu/soundtrack/articles/${id}`;
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function isBlock(value: unknown): value is Block {
  if (typeof value !== "object" || value === null || !("kind" in value)) return false;
  if (value.kind === "heading" || value.kind === "paragraph") {
    return "text" in value && isText(value.text);
  }
  return (
    value.kind === "list" &&
    "items" in value &&
    Array.isArray(value.items) &&
    value.items.length > 0 &&
    value.items.every(isText)
  );
}

export function performanceTopic(article: Article) {
  const text = [
    article.title,
    ...article.blocks.flatMap((block) => (block.kind === "list" ? block.items : [block.text])),
  ]
    .join("\n")
    .normalize("NFKC");
  if (!/(?:^|[^a-z])pp(?![a-z])|performance points?/i.test(text)) return null;
  const target = article.title.normalize("NFKC").match(/(\d{1,4})\s*pp(?![a-z])/i);
  return { target: target ? Number(target[1]) : null };
}
