import type { ChatGPT } from "../lib/chatgpt";
import { devReply } from "./devReply";

let connected = false;

export const mockChatGPT: ChatGPT = {
  available: true,
  async getSession() {
    return { connected, email: null, canRunPrompts: connected };
  },
  async signIn() {
    connected = true;
    return "connected";
  },
  async signOut() {
    connected = false;
    return { remoteRevocationConfirmed: true };
  },
  async listModels() {
    return [{ slug: "dev", displayName: "開発用サンプル" }];
  },
  async *runPrompt() {
    for await (const text of devReply()) yield { text };
  },
};
