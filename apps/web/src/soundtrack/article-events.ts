import { isBlock, type Article } from "./article";

export async function readArticleEvents(response: Response, publish: (article: Article) => void) {
  if (!response.body || !response.headers.get("Content-Type")?.startsWith("text/event-stream")) {
    throw new Error("記事のストリームを受け取れませんでした。");
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const article: Article = { title: "", blocks: [] };
  let remainder = "";
  let completed = false;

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
        "code" in event && event.code === "invalid_article"
          ? "ChatGPTの返答が記事データの形式ではありませんでした。"
          : "ChatGPTの記事生成に失敗しました。",
      );
    }
    if (
      event.type === "title" &&
      !article.title &&
      "title" in event &&
      typeof event.title === "string"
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
