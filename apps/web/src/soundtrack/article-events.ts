import { isBlock, type Article } from "../../shared/soundtrack/article";
import { isWebSource, type WebSource } from "../../shared/soundtrack/source";

export async function readArticleEvents(
  response: Response,
  publish: (article: Article) => void,
  publishSources: (sources: WebSource[]) => void,
) {
  if (!response.body || !response.headers.get("Content-Type")?.startsWith("text/event-stream")) {
    throw new Error("記事のストリームを受け取れませんでした。");
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const article: Article = { title: "", blocks: [] };
  let remainder = "";
  let completed = false;
  let sourced = false;

  function consume(frame: string) {
    const data = frame
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data) return;
    const event: unknown = JSON.parse(data);
    if (completed || typeof event !== "object" || event === null || !("type" in event)) {
      throw new Error("記事ストリームの形式が正しくありません。");
    }
    if (event.type === "error") {
      throw new Error(
        "code" in event && event.code === "web_research_failed"
          ? "Web検索で出典を確認できなかったため、記事は生成しませんでした。"
          : "code" in event && event.code === "invalid_article"
            ? "ChatGPTの返答が記事データの形式ではありませんでした。"
            : "ChatGPTの記事生成に失敗しました。",
      );
    }
    if (
      event.type === "sources" &&
      !sourced &&
      "sources" in event &&
      Array.isArray(event.sources) &&
      event.sources.length &&
      event.sources.every(isWebSource)
    ) {
      sourced = true;
      publishSources(event.sources);
      return;
    }
    if (
      event.type === "title" &&
      sourced &&
      !article.title &&
      "title" in event &&
      typeof event.title === "string" &&
      event.title.trim()
    ) {
      article.title = event.title;
    } else if (
      event.type === "block" &&
      article.title &&
      "block" in event &&
      isBlock(event.block)
    ) {
      article.blocks.push(event.block);
    } else if (event.type === "complete" && article.title && article.blocks.length) {
      completed = true;
      return;
    } else {
      throw new Error("記事ストリームの形式が正しくありません。");
    }
    publish({ title: article.title, blocks: [...article.blocks] });
  }

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const frames = (remainder + value).split(/\r?\n\r?\n/);
      remainder = frames.pop() ?? "";
      frames.forEach(consume);
    }
    if (!completed || remainder.trim()) throw new Error("記事が完成する前に接続が終了しました。");
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
