import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { mockChatGPT } from "../mock/chatgpt";
import type { Citation } from "./citations";
import type { Message } from "./conversation";

export type Session = { connected: boolean; email: string | null; canRunPrompts: boolean };
export type Model = { slug: string; displayName: string };
type Prompt = { model: string; webSearch: boolean; messages: Message[]; article: boolean };
type Reply = { text: string; citations?: Citation[] };

export interface ChatGPT {
  available: boolean;
  getSession(): Promise<Session>;
  signIn(): Promise<void>;
  signOut(): Promise<{ remoteRevocationConfirmed: boolean }>;
  listModels(): Promise<Model[]>;
  runPrompt(prompt: Prompt, onDelta: (delta: string) => void): Promise<Reply>;
  onCallback(handler: (status: string) => Promise<void>): Promise<() => void>;
}

const desktop: ChatGPT = {
  available: isTauri(),
  getSession: () => invoke("get_session"),
  async signIn() {
    await openUrl(await invoke<string>("begin_sign_in"));
  },
  signOut: () => invoke("sign_out"),
  listModels: () => invoke("list_models"),
  runPrompt(prompt, onDelta) {
    const channel = new Channel<string>();
    channel.onmessage = onDelta;
    return invoke<Reply>("run_prompt", { ...prompt, onDelta: channel });
  },
  onCallback: (handler) => listen<string>("chatgpt:sign-in", ({ payload }) => handler(payload)),
};

export const chatgpt: ChatGPT =
  import.meta.env.DEV && import.meta.env.VITE_MOCK_STREAM === "true" ? mockChatGPT : desktop;
