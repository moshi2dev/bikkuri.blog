import "./styles/index.css";
import { createApp } from "vue";
import App from "./App.vue";
import { installRouter } from "./router";
import { useTabFocus } from "./lib/tabFocus";

if (navigator.userAgent.includes("iPhone")) {
  const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (viewport) viewport.content += ", maximum-scale=1";
}

createApp(App).use(installRouter).use(useTabFocus).mount("#app");
