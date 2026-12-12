import type { ArticleEvent } from "./generate";
import type { WebSource } from "../../shared/soundtrack/source";

type Event =
  | ArticleEvent
  | { type: "sources"; sources: WebSource[] }
  | { type: "complete" }
  | { type: "error"; code: "web_research_failed" | "invalid_article" | "generation_failed" };

export function articleEvents(run: (send: (event: Event) => void) => Promise<void>) {
  const encoder = new TextEncoder();
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: Event) => {
        if (!cancelled) controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      void run(send).then(
        () => {
          if (!cancelled) controller.close();
        },
        (error: unknown) => {
          if (!cancelled) controller.error(error);
        },
      );
    },
    cancel() {
      cancelled = true;
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
