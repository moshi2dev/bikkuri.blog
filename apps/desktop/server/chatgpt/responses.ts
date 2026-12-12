import {
  fetchModels,
  openResponsesStream,
  readChatGptStream,
  responsePayload,
  type Citation,
} from "@bikkuri/chatgpt/responses";
import { ERROR_CODES } from "../../src/lib/errors.ts";
import { getUsableCredential } from "@bikkuri/chatgpt/credentials";
import { resource } from "@bikkuri/chatgpt/token";
import type { ChatMessage } from "./validation.ts";

export type ResponseCitation = Citation;
export type ChatResponse = { text: string; citations: ResponseCitation[] };

export async function listModels() {
  const credential = await getUsableCredential();
  return fetchModels(resource, credential.accessToken).catch(() => {
    throw new Error(ERROR_CODES.MODEL_LIST_FAILED);
  });
}

export async function readResponseStream(
  stream: ReadableStream<Uint8Array>,
): Promise<ChatResponse> {
  try {
    const { text, citations } = await readChatGptStream(stream);
    return { text, citations };
  } catch {
    throw new Error(ERROR_CODES.RESPONSE_FAILED);
  }
}

export function createResponsePayload(model: string, messages: ChatMessage[], webSearch: boolean) {
  return responsePayload(model, messages, webSearch ? "optional" : "off");
}

export async function runPrompt(model: string, messages: ChatMessage[], webSearch: boolean) {
  const credential = await getUsableCredential();
  const stream = await openResponsesStream(
    resource,
    credential.accessToken,
    model,
    messages,
    webSearch ? "optional" : "off",
  ).catch(() => {
    throw new Error(ERROR_CODES.REQUEST_FAILED);
  });
  return readResponseStream(stream);
}
