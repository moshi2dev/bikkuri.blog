import type { ChatGPT } from "../lib/chatgpt";
import { devReply } from "./devReply";

const sessionKey = "mock.chatgpt.connected";
let callback: ((status: string) => Promise<void>) | undefined;

export const mockChatGPT: ChatGPT = {
  available: true,
  async getSession() {
    const connected = sessionStorage.getItem(sessionKey) === "true";
    return { connected, email: null, canRunPrompts: connected };
  },
  async signIn() {
    sessionStorage.setItem(sessionKey, "true");
    await callback?.("connected");
  },
  async onCallback(handler) {
    callback = handler;
    return () => {
      callback = undefined;
    };
  },
  async signOut() {
    sessionStorage.removeItem(sessionKey);
    return { remoteRevocationConfirmed: true };
  },
  async listModels() {
    return [
      { slug: "dev", displayName: "開発用サンプル" },
      { slug: "dev-alternate", displayName: "開発用サンプル B" },
    ];
  },
  runPrompt: ({ article }, onDelta) => devReply(article, onDelta),
};
