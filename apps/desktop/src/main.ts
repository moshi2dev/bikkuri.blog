import { VueQueryPlugin } from "@tanstack/vue-query";
import ConfirmationService from "primevue/confirmationservice";
import PrimeVue from "primevue/config";
import { preset } from "./styles/primevue";
import { createApp } from "vue";
import App from "./App.vue";
import { installRouter } from "./router";
import { useTabFocus } from "./lib/tabFocus";

if (navigator.userAgent.includes("iPhone")) {
  const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (viewport) viewport.content += ", maximum-scale=1";
}

createApp(App)
  .use(PrimeVue, {
    theme: { preset, options: { darkModeSelector: false, cssLayer: { name: "primevue" } } },
  })
  .use(ConfirmationService)
  .use(VueQueryPlugin)
  .use(installRouter)
  .use(useTabFocus)
  .mount("#app");
