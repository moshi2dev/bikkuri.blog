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
  signIn(): Promise<void>;
  signOut(): Promise<{ remoteRevocationConfirmed: boolean }>;
  listModels(): Promise<Model[]>;
  runPrompt(prompt: Prompt): AsyncIterable<Reply>;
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
  async *runPrompt(prompt) {
    yield await invoke<Reply>("run_prompt", prompt);
  },
  async onCallback(handler) {
    async function handleUrls(urls: string[]) {
      const status = urls
        .map((value) => new URL(value))
        .find(
          (url) =>
            url.protocol === "bikkuri:" && url.hostname === "auth" && url.pathname === "/callback",
        )
        ?.searchParams.get("chatgpt");
      if (status) await handler(status);
    }
    const unsubscribe = await onOpenUrl(handleUrls);
    try {
      const urls = await getCurrent();
      if (urls) await handleUrls(urls);
      return unsubscribe;
    } catch (error) {
      unsubscribe();
      throw error;
    }
  },
};

export const chatgpt: ChatGPT =
  import.meta.env.DEV && import.meta.env.VITE_MOCK_STREAM === "true" ? mockChatGPT : desktop;
