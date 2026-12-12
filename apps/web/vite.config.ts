import { defineConfig } from "@vizejs/vite-plugin/vite-plus";
import { chatgptLocalApi } from "./server/chatgpt/plugin";
import { osuLocalApi } from "./server/osu/plugin";
import { soundtrackLocalApi } from "./server/soundtrack/plugin";

export default defineConfig(
  {
    plugins: [chatgptLocalApi(), soundtrackLocalApi(), osuLocalApi()],
    server: {
      host: "127.0.0.1",
      strictPort: true,
    },
  },
  { tasks: false },
).withVue({});
