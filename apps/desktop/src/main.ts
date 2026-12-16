import "./style.css";
import { createApp } from "vue";
import App from "./App.vue";
import { installRouter } from "./router";

createApp(App).use(installRouter).mount("#app");
