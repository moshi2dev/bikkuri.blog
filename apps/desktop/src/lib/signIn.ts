import { onMounted, onUnmounted, ref } from "vue";
import { auth } from "./auth";
import { isWeb } from "./platform";
import { ERROR_CODES, getErrorMessage } from "./errors";
import { endSession, refreshSession, session, sessionError } from "./session";

type StatusNotice = { severity: "info" | "success" | "warn"; summary: string };

export const canSignIn = auth.available;
export const signingOut = ref(false);
export const statusNotice = ref<StatusNotice | undefined>(undefined);
export const signingIn = ref(false);

export async function signIn() {
  if (signingIn.value) return;
  signingIn.value = true;
  statusNotice.value = isWeb
    ? undefined
    : {
        severity: "info",
        summary: "ブラウザーに表示された手順を続けてください。",
      };
  sessionError.value = "";
  try {
    await auth.signIn();
  } catch (error) {
    statusNotice.value = undefined;
    sessionError.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  } finally {
    signingIn.value = false;
  }
}

export async function signOut() {
  if (signingOut.value) return;
  signingOut.value = true;
  statusNotice.value = undefined;
  sessionError.value = "";
  try {
    const result = await endSession();
    statusNotice.value =
      isWeb || result.remoteRevocationConfirmed
        ? { severity: "success", summary: "サインアウトしました。" }
        : {
            severity: "warn",
            summary: "この端末からサインアウトしました。OpenAI側の接続解除は確認できませんでした。",
          };
  } catch (error) {
    sessionError.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  } finally {
    signingOut.value = false;
  }
}

function showCallbackFailure(status: string) {
  if (status === "plan_usage_disabled")
    statusNotice.value = { severity: "warn", summary: "プラン利用を許可して再接続してください。" };
  if (status === "permission_not_granted")
    statusNotice.value = { severity: "warn", summary: "プラン利用が許可されませんでした。" };
  if (status === "expired_sign_in")
    statusNotice.value = {
      severity: "warn",
      summary: "時間が経ったため、もう一度お試しください。",
    };
  if (status === "sign_in_failed" || status === "invalid_callback") {
    statusNotice.value = undefined;
    sessionError.value = "認証に失敗しました。再試行してください。";
  }
}

export async function handleSignInCallback(callbackStatus: string) {
  if (callbackStatus === "connected") {
    statusNotice.value = undefined;
    await refreshSession();
    if (!sessionError.value && !session.value.connected)
      statusNotice.value = {
        severity: "warn",
        summary: "接続を確認できませんでした。もう一度お試しください。",
      };
    return;
  }
  showCallbackFailure(callbackStatus);
}

export function useSignInCallback() {
  let disposed = false;
  let unsubscribe: (() => void) | undefined;
  onMounted(async () => {
    if (!canSignIn || !auth.onCallback) return;
    try {
      unsubscribe = await auth.onCallback(handleSignInCallback);
      if (disposed) return unsubscribe();
    } catch (error) {
      sessionError.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
    }
  });

  onUnmounted(() => {
    disposed = true;
    unsubscribe?.();
  });
}
