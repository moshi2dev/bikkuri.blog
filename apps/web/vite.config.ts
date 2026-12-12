import { defineConfig } from "@vizejs/vite-plugin/vite-plus";
import { chatgptLocalApi } from "./vite/chatgpt-local-api.js";

export default defineConfig(
  {
    plugins: [chatgptLocalApi()],
    server: {
      host: "127.0.0.1",
      strictPort: true,
    },
  },
  { tasks: false },
).withVue({});
