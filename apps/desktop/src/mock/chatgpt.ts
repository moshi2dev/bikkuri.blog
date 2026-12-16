import type { ChatGPT } from "../lib/chatgpt";
import { devReply } from "./devReply";

let connected = false;
let callback: ((urls: string[]) => Promise<void>) | undefined;

export const mockChatGPT: ChatGPT = {
  available: true,
  async getSession() {
    return { connected, email: null, canRunPrompts: connected };
  },
  async signIn() {
    connected = true;
    await callback?.(["bikkuri://auth/callback?chatgpt=connected"]);
  },
  async onCallback(handler) {
    callback = handler;
    return () => {
      callback = undefined;
    };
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
