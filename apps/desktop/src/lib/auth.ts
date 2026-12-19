import { chatgpt } from "./chatgpt";
import { isWeb } from "./platform";
import { webRequest } from "./webRequest";

export type Session = { connected: boolean; email: string | null; canRunPrompts: boolean };

export interface AuthClient {
  available: boolean;
  getSession(): Promise<Session>;
  signIn(): Promise<void>;
  signOut(): Promise<{ remoteRevocationConfirmed: boolean }>;
  onCallback?(handler: (status: string) => Promise<void>): Promise<() => void>;
}

const keycloak: AuthClient = {
  available: true,
  async getSession() {
    const res = await fetch("/api/session", { redirect: "error" });
    if (res.status === 401) return { connected: false, email: null, canRunPrompts: false };
    if (!res.ok) throw new Error();
    return res.json();
  },
  async signIn() {
    const returnTo = new URLSearchParams(location.search).get("returnTo") ?? "/";
    location.assign("/auth/login?" + new URLSearchParams({ returnTo }));
  },
  async signOut() {
    await webRequest("/auth/logout", {});
    // 生成した記事や再生中のプレイリストもメモリから破棄する。
    location.replace("/login");
    return { remoteRevocationConfirmed: false };
  },
};

export const auth: AuthClient = isWeb ? keycloak : chatgpt;
