import { invoke, isTauri } from "@tauri-apps/api/core";
import { ref } from "vue";
import { ERROR_CODES, getErrorMessage } from "./errors";

type Session = {
  connected: boolean;
  email: string | null;
  canRunPrompts: boolean;
};

export const devStream = import.meta.env.DEV && import.meta.env.VITE_MOCK_STREAM === "true";
export const devBrowser = import.meta.env.DEV && !isTauri();
export const signedOut: Session = { connected: false, email: null, canRunPrompts: false };
export const session = ref<Session>(
  devStream ? { connected: true, email: null, canRunPrompts: true } : signedOut,
);
export const sessionError = ref("");

export async function refreshSession() {
  sessionError.value = "";
  try {
    session.value = await invoke<Session>("get_session");
  } catch (error) {
    sessionError.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  }
}

export const sessionReady = devBrowser || devStream ? Promise.resolve() : refreshSession();
