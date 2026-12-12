import { onMounted, ref } from "vue";
import { isLocalBrowser } from "./local-browser";
import { authorizationUrl } from "./authorization-url";

interface Session {
  connected: boolean;
  email: string | null;
  canRunPrompts: boolean;
}

function isSession(value: unknown): value is Session {
  return (
    typeof value === "object" &&
    value !== null &&
    "connected" in value &&
    typeof value.connected === "boolean" &&
    "email" in value &&
    (value.email === null || typeof value.email === "string") &&
    "canRunPrompts" in value &&
    typeof value.canRunPrompts === "boolean"
  );
}

export function useChatGptSession() {
  const session = ref<Session>();

  const pending = ref(false);
  const status = ref("");
  const error = ref("");
  const local = isLocalBrowser();

  onMounted(async () => {
    if (!local) return;
    const url = new URL(window.location.href);
    const outcome = url.searchParams.get("chatgpt");
    if (outcome === "plan_usage_disabled" || outcome === "permission_not_granted") {
      status.value = "ChatGPTのプラン利用を許可してください。";
    } else if (outcome === "expired_sign_in") {
      error.value = "ChatGPTの認証期限が切れました。";
    } else if (outcome === "invalid_callback" || outcome === "sign_in_failed") {
      error.value = "ChatGPTの認証に失敗しました。";
    }
    if (outcome) {
      url.searchParams.delete("chatgpt");
      window.history.replaceState(window.history.state, "", url);
    }
    try {
      pending.value = true;
      const response = await fetch("/api/chatgpt/session");
      if (!response.ok) throw new Error();
      const data: unknown = await response.json();
      if (!isSession(data)) throw new Error();
      session.value = data;
    } catch {
      error.value = "ChatGPTのログイン状態を取得できませんでした。";
    } finally {
      pending.value = false;
    }
  });

  async function signIn() {
    pending.value = true;
    error.value = "";
    status.value = "";
    try {
      const response = await fetch("/api/chatgpt/sign-in", { method: "POST" });
      if (!response.ok) throw new Error();
      window.location.assign(await authorizationUrl(response, "https://auth.openai.com"));
    } catch {
      pending.value = false;
      error.value = "ChatGPTのログインを開始できませんでした。";
    }
  }

  async function signOut() {
    pending.value = true;
    error.value = "";
    try {
      const response = await fetch("/api/chatgpt/sign-out", { method: "POST" });
      if (!response.ok) throw new Error();
      const data: unknown = await response.json();
      session.value = undefined;

      status.value =
        typeof data === "object" &&
        data !== null &&
        "remoteRevocationConfirmed" in data &&
        data.remoteRevocationConfirmed === true
          ? "ChatGPTからサインアウトしました。"
          : "端末からサインアウトしました。OpenAI側の失効は確認できませんでした。";
    } catch {
      error.value = "ChatGPTからサインアウトできませんでした。";
    } finally {
      pending.value = false;
    }
  }
  return { session, local, pending, status, error, signIn, signOut };
}
