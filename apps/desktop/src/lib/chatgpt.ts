import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import { openUrl } from "@tauri-apps/plugin-opener";
import { mockChatGPT } from "../mock/chatgpt";
import type { Citation } from "./citations";
import type { Message } from "./conversation";

export type Session = { connected: boolean; email: string | null; canRunPrompts: boolean };
export type Model = { slug: string; displayName: string };
type Prompt = { model: string; webSearch: boolean; messages: Message[] };
type Reply = { text: string; citations?: Citation[] };

export interface ChatGPT {
  available: boolean;
  getSession(): Promise<Session>;
  signIn(): Promise<"pending" | "connected">;
  signOut(): Promise<{ remoteRevocationConfirmed: boolean }>;
  listModels(): Promise<Model[]>;
  runPrompt(prompt: Prompt): AsyncIterable<Reply>;
  onCallback?(handler: (urls: string[]) => Promise<void>): Promise<() => void>;
}

const desktop: ChatGPT = {
  available: isTauri(),
  getSession: () => invoke("get_session"),
  async signIn() {
    await openUrl(await invoke<string>("begin_sign_in"));
    return "pending";
  },
  signOut: () => invoke("sign_out"),
  listModels: () => invoke("list_models"),
  async *runPrompt(prompt) {
    yield await invoke<Reply>("run_prompt", prompt);
  },
  async onCallback(handler) {
    const unsubscribe = await onOpenUrl(handler);
    const urls = await getCurrent();
    if (urls) await handler(urls);
    return unsubscribe;
  },
};

export const chatgpt: ChatGPT =
  import.meta.env.DEV && import.meta.env.VITE_MOCK_STREAM === "true" ? mockChatGPT : desktop;
