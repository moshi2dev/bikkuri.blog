import { defineConfig } from "@vizejs/vite-plugin/vite-plus";
import { chatgptLocalApi } from "./server/chatgpt/plugin";
import { osuLocalApi } from "./server/osu/plugin";
import { soundtrackDemo } from "./server/soundtrack/plugin";

export default defineConfig(
  {
    plugins: [chatgptLocalApi(), osuLocalApi(), soundtrackDemo()],
    server: {
      host: "127.0.0.1",
      strictPort: true,
    },
  },
  { tasks: false },
).withVue({});
