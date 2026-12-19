import { createParser } from "eventsource-parser";
import type { AiClient, Reply } from "./ai";
import { ERROR_CODES, isErrorCode } from "./errors";
import { webRequest } from "./webRequest";

export const webAi: AiClient = {
  async listModels() {
    return (await webRequest("/api/models")).json();
  },
  async runPrompt(prompt, onDelta) {
    const { body } = await webRequest("/api/prompt", prompt);
    if (!body) throw new Error(ERROR_CODES.RESPONSE_FAILED);
    let text = "";
    let reply: Reply | undefined;
    const parser = createParser({
      onEvent({ event, data }) {
        if (event === "delta") {
          text += data;
          onDelta(data);
        } else if (event === "done") {
          const { citations, searchUnavailable } = JSON.parse(data);
          reply = { text, citations, searchUnavailable };
        } else
          throw new Error(
            event === "error" && isErrorCode(data) ? data : ERROR_CODES.RESPONSE_FAILED,
          );
      },
    });
    const decoder = new TextDecoder();
    await body.pipeTo(
      new WritableStream({
        write(chunk) {
          parser.feed(decoder.decode(chunk, { stream: true }));
        },
      }),
    );
    if (!reply) throw new Error(ERROR_CODES.RESPONSE_FAILED);
    return reply;
  },
};
