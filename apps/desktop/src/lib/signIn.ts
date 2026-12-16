import { onMounted, onUnmounted, ref } from "vue";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ERROR_CODES, getErrorMessage } from "./errors";
import { refreshSession, session, sessionError } from "./session";

export const statusMessage = ref("");
export const signingIn = ref(false);

export async function signIn() {
  if (signingIn.value) return;
  signingIn.value = true;
  statusMessage.value = "ChatGPT の認証ページを開いています。";
  sessionError.value = "";
  try {
    const authorizationUrl = await invoke<string>("begin_sign_in");
    if (isTauri()) await openUrl(authorizationUrl);
    statusMessage.value = "ブラウザーで ChatGPT にサインインしてください。";
  } catch (error) {
    statusMessage.value = "";
    sessionError.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  } finally {
    signingIn.value = false;
  }
}

function showCallbackFailure(status: string) {
  if (status === "plan_usage_disabled")
    statusMessage.value = "プラン利用を許可して再接続してください。";
  if (status === "permission_not_granted")
    statusMessage.value = "プラン利用が許可されませんでした。";
  if (status === "expired_sign_in") statusMessage.value = "認証期限切れ。再接続してください。";
  if (status === "sign_in_failed" || status === "invalid_callback") {
    sessionError.value = "認証に失敗しました。再試行してください。";
  }
}

async function handleDesktopCallback(urls: string[]) {
  const callbackStatus = urls
    .map((value) => new URL(value))
    .find(
      (url) =>
        url.protocol === "bikkuri:" && url.hostname === "auth" && url.pathname === "/callback",
    )
    ?.searchParams.get("chatgpt");
  if (
    !callbackStatus ||
    ![
      "connected",
      "plan_usage_disabled",
      "permission_not_granted",
      "expired_sign_in",
      "sign_in_failed",
      "invalid_callback",
    ].includes(callbackStatus)
  ) {
    return;
  }

  if (callbackStatus === "connected") {
    await refreshSession();
    if (sessionError.value) return;
    statusMessage.value = session.value.connected
      ? "ChatGPT に接続しました。"
      : "認証状態を確認できませんでした。もう一度お試しください。";
    return;
  }
  showCallbackFailure(callbackStatus);
}

export function useSignInCallback() {
  let removeDeepLinkListener: (() => void) | undefined;
  onMounted(async () => {
    if (!isTauri()) return;
    removeDeepLinkListener = await onOpenUrl((urls) => {
      void handleDesktopCallback(urls).catch((error) => {
        sessionError.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
      });
    });
    const currentUrls = await getCurrent();
    if (currentUrls) await handleDesktopCallback(currentUrls);

    const callbackStatus = new URLSearchParams(window.location.search).get("chatgpt");
    if (callbackStatus) showCallbackFailure(callbackStatus);
    if (callbackStatus) window.history.replaceState({}, "", window.location.pathname);
  });

  onUnmounted(() => removeDeepLinkListener?.());
}
