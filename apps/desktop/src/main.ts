import "./styles/index.css";
import ConfirmationService from "primevue/confirmationservice";
import PrimeVue from "primevue/config";
import Aura from "@primeuix/themes/aura";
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
    theme: { preset: Aura, options: { darkModeSelector: false, cssLayer: { name: "primevue" } } },
  })
  .use(ConfirmationService)
  .use(installRouter)
  .use(useTabFocus)
  .mount("#app");
