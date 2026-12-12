import { runPrompt } from "../chatgpt/responses";

export type Ask = (prompt: string, delta?: (text: string) => void) => Promise<string>;

export function askChatGpt(model: string, signal?: AbortSignal): Ask {
  return (prompt, delta) => runPrompt(model, [{ role: "user", content: prompt }], delta, signal);
}
