import { defineConfig } from "@vizejs/vite-plugin/vite-plus";
import { chatgptLocalApi } from "./server/chatgpt/plugin";
import { osuLocalApi } from "./server/osu/plugin";

export default defineConfig(
  {
    plugins: [chatgptLocalApi(), osuLocalApi()],
    server: {
      host: "127.0.0.1",
      strictPort: true,
    },
  },
  { tasks: false },
).withVue({});
