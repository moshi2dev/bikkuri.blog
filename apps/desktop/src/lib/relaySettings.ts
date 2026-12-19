import { ref } from "vue";
import { isWeb } from "./platform";

const defaultRelayUrl = "wss://relay.moshi2.dev/";

export const relayUrl = ref((isWeb && import.meta.env.VITE_RELAY_URL) || defaultRelayUrl);
