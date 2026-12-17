import { onMounted, onUnmounted, ref } from "vue";
import { chatgpt } from "./chatgpt";
import { ERROR_CODES, getErrorMessage } from "./errors";
import { endSession, refreshSession, session, sessionError } from "./session";

export const canSignIn = chatgpt.available;
export const signingOut = ref(false);
export const statusMessage = ref("");
export const signingIn = ref(false);

export async function signIn() {
  if (signingIn.value) return;
  signingIn.value = true;
  statusMessage.value = "ブラウザーで ChatGPT にサインインしてください。";
  sessionError.value = "";
  try {
    await chatgpt.signIn();
  } catch (error) {
    statusMessage.value = "";
    sessionError.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  } finally {
    signingIn.value = false;
  }
}

export async function signOut() {
  if (signingOut.value) return;
  signingOut.value = true;
  sessionError.value = "";
  try {
    const result = await endSession();
    statusMessage.value = result.remoteRevocationConfirmed
      ? "サインアウトしました。"
      : "端末からサインアウトしました。OpenAI 側の失効は確認できませんでした。";
  } catch (error) {
    sessionError.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  } finally {
    signingOut.value = false;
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

export async function handleSignInCallback(callbackStatus: string) {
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
  let disposed = false;
  let unsubscribe: (() => void) | undefined;
  onMounted(async () => {
    if (!canSignIn) return;
    try {
      unsubscribe = await chatgpt.onCallback(handleSignInCallback);
      if (disposed) return unsubscribe();
    } catch (error) {
      sessionError.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
    }

    const callbackStatus = new URLSearchParams(window.location.search).get("chatgpt");
    if (callbackStatus) showCallbackFailure(callbackStatus);
    if (callbackStatus) window.history.replaceState({}, "", window.location.pathname);
  });

  onUnmounted(() => {
    disposed = true;
    unsubscribe?.();
  });
}
