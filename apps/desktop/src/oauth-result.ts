import PrimeVue from "primevue/config";
import { createApp } from "vue";
import { useTabFocus } from "./lib/tabFocus";
import { primeVueOptions } from "./styles/primevue";
import OAuthResultView from "./views/OAuthResultView.vue";

createApp(OAuthResultView, { status: location.hash.slice(1) })
  .use(PrimeVue, primeVueOptions)
  .use(useTabFocus)
  .mount("#app");
