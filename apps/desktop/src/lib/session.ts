import { invoke, isTauri } from "@tauri-apps/api/core";
import { ref } from "vue";
import { ERROR_CODES, getErrorMessage } from "./errors";

type Session = {
  connected: boolean;
  email: string | null;
  canRunPrompts: boolean;
};

export const signedOut: Session = { connected: false, email: null, canRunPrompts: false };
export const session = ref(signedOut);
export const sessionError = ref("");

export async function refreshSession() {
  sessionError.value = "";
  try {
    session.value = await invoke<Session>("get_session");
  } catch (error) {
    session.value = signedOut;
    sessionError.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  }
}

export const sessionReady = isTauri() ? refreshSession() : Promise.resolve();
