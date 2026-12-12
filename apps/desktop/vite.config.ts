import { defineConfig } from "@vizejs/vite-plugin/vite-plus";

export default defineConfig(
  {
    run: {
      tasks: {
        anvil: {
          command: "podman compose run --rm -T --service-ports --name bikkuri-anvil anvil",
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
