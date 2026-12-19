import { chatgpt } from "./chatgpt";
import { isWeb } from "./platform";
import { webAi } from "./webAi";
import type { Citation } from "./citations";
import type { Message } from "./conversation";

export type Model = { slug: string; displayName: string };
export type Prompt = { model: string; webSearch: boolean; messages: Message[]; article: boolean };
export type Reply = { text: string; citations?: Citation[]; searchUnavailable?: boolean };

export interface AiClient {
  listModels(): Promise<Model[]>;
  runPrompt(prompt: Prompt, onDelta: (delta: string) => void): Promise<Reply>;
}

export const ai: AiClient = isWeb ? webAi : chatgpt;
