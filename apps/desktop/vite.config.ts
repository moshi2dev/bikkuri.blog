import { defineConfig } from "@vizejs/vite-plugin/vite-plus";

export default defineConfig(
  {
    run: {
      tasks: {
        anvil: {
          command: "vpx scripts/run-anvil.ts",
          cache: false,
        },
      },
    },
    server: {
      host: "127.0.0.1",
      strictPort: true,
    },
  },
  { tasks: false },
).withVue({});
