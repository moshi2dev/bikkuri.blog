import type { IncomingMessage } from "node:http";
import { readJson } from "../read-json";
import { listModels, researchTopic, WebResearchError } from "../chatgpt/responses";
import { articleEvents } from "./article-events";
import { askChatGpt } from "./ask";
import { generateArticle, InvalidArticleError } from "./generate";
import type { PlaybackJob } from "./playback-jobs";
import { json } from "./json";

export async function articleResponse(
  request: IncomingMessage,
  entry: PlaybackJob,
  signal: AbortSignal,
) {
  try {
    const input = await readJson(request).catch(() => null);
    const topic = typeof input?.topic === "string" ? input.topic.trim() : "";
    if (!topic) {
      entry.selected.resolve(null);
      return json({ error: "invalid_topic" }, 400);
    }
    const model = input?.model;
    if (
      typeof model !== "string" ||
      !model ||
      !(await listModels(signal)).some(({ slug }) => slug === model)
    ) {
      entry.selected.resolve(null);
      return json({ error: "invalid_model" }, 400);
    }
    return articleEvents(async (send) => {
      try {
        const research = await researchTopic(model, topic, signal);
        send({ type: "sources", sources: research.sources });
        const article = await generateArticle(
          topic,
          research.notes,
          askChatGpt(model, signal),
          send,
        );
        signal.throwIfAborted();
        entry.state = { phase: "ready", article, model };
        send({ type: "complete" });
      } catch (error) {
        entry.selected.resolve(null);
        send({
          type: "error",
          code:
            error instanceof WebResearchError
              ? "web_research_failed"
              : error instanceof InvalidArticleError
                ? "invalid_article"
                : "generation_failed",
        });
      }
    });
  } catch (error) {
    entry.selected.resolve(null);
    throw error;
  }
}
