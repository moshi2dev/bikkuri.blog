import { readonly, ref } from "vue";
import { chatgpt, type Session } from "./chatgpt";
import { ERROR_CODES, getErrorMessage } from "./errors";

const signedOut: Session = { connected: false, email: null, canRunPrompts: false };
const current = ref(signedOut);
export const session = readonly(current);
export const sessionError = ref("");
export const runningPrompt = ref(false);
let activePrompts = 0;

export function beginPrompt() {
  activePrompts++;
  runningPrompt.value = true;
  return () => {
    activePrompts--;
    runningPrompt.value = activePrompts > 0;
  };
}

export async function endSession() {
  const result = await chatgpt.signOut();
  current.value = signedOut;
  return result;
}

export async function refreshSession() {
  sessionError.value = "";
  try {
    current.value = await chatgpt.getSession();
  } catch (error) {
    current.value = signedOut;
    sessionError.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  }
}

export const sessionReady = chatgpt.available ? refreshSession() : Promise.resolve();
