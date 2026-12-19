import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { mockChatGPT } from "../mock/chatgpt";
import type { AiClient, Reply } from "./ai";
import type { AuthClient } from "./auth";

export interface ChatGPT extends AiClient, AuthClient {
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
    const channel = new Channel<string>(onDelta);
    return invoke<Reply>("run_prompt", { ...prompt, onDelta: channel });
  },
  onCallback: (handler) => listen<string>("chatgpt:sign-in", ({ payload }) => handler(payload)),
};

export const chatgpt: ChatGPT =
  import.meta.env.DEV && import.meta.env.VITE_MOCK_STREAM === "true" ? mockChatGPT : desktop;
