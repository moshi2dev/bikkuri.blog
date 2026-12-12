import { defineConfig } from "@vizejs/vite-plugin/vite-plus";

export default defineConfig(
  {
    server: {
      host: "127.0.0.1",
      strictPort: true,
    },
  },
  { tasks: false },
).withVue({});
