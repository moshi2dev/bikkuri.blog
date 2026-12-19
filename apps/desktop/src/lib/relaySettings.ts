import { ref } from "vue";
import { isWeb } from "./platform";

export const relayUrl = ref(
  isWeb ? import.meta.env.VITE_RELAY_URL || "wss://relay.moshi2.dev/" : "wss://relay.mohsi2.dev",
);
