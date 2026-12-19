import { readonly, ref } from "vue";
import { auth, type Session } from "./auth";
import { ERROR_CODES, getErrorMessage } from "./errors";

const signedOut: Session = { connected: false, email: null, canRunPrompts: false };
const current = ref(signedOut);
export const session = readonly(current);
export const sessionError = ref("");

export async function endSession() {
  const result = await auth.signOut();
  current.value = signedOut;
  return result;
}

export async function refreshSession() {
  sessionError.value = "";
  try {
    current.value = await auth.getSession();
  } catch (error) {
    current.value = signedOut;
    sessionError.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  }
}

export const sessionReady = auth.available ? refreshSession() : Promise.resolve();
