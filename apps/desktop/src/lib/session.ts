import { ref } from "vue";
import { chatgpt, type Session } from "./chatgpt";
import { ERROR_CODES, getErrorMessage } from "./errors";

export const signedOut: Session = { connected: false, email: null, canRunPrompts: false };
export const session = ref(signedOut);
export const sessionError = ref("");

export async function refreshSession() {
  sessionError.value = "";
  try {
    session.value = await chatgpt.getSession();
  } catch (error) {
    session.value = signedOut;
    sessionError.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  }
}

export const sessionReady = chatgpt.available ? refreshSession() : Promise.resolve();
