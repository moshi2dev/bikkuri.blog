export interface WebSource {
  url: string;
  title: string;
}

export function isWebSource(value: unknown): value is WebSource {
  if (
    typeof value !== "object" ||
    value === null ||
    !("url" in value) ||
    typeof value.url !== "string" ||
    !("title" in value) ||
    typeof value.title !== "string" ||
    !URL.canParse(value.url)
  )
    return false;
  const url = new URL(value.url);
  return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
}
