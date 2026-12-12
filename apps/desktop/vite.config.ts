import { defineConfig } from "@vizejs/vite-plugin/vite-plus";
import { chatgptLocalApi } from "./server/chatgpt/plugin.ts";

export default defineConfig(
  {
    plugins: [chatgptLocalApi()],
    pack: {
      deps: {
        alwaysBundle: ["@bikkuri/chatgpt/responses", "jose"],
        neverBundle: ["@napi-rs/keyring"],
      },
    },
    server: {
      host: "127.0.0.1",
      strictPort: true,
    },
  },
  { tasks: false },
).withVue({});
