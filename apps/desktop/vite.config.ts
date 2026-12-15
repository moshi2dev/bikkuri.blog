import { defineConfig } from "@vizejs/vite-plugin/vite-plus";

const engine = process.env.CONTAINER_ENGINE ?? "docker";

function compose(command: "up -d" | "down") {
  return {
    command:
      engine === "docker" || engine === "podman"
        ? `${engine} compose ${command}`
        : `node -e "console.error('CONTAINER_ENGINE に docker または podman を指定してください。'); process.exit(1)"`,
    cache: false,
  };
}

export default defineConfig(
  {
    run: {
      tasks: {
        "anvil:up": compose("up -d"),
        "anvil:down": compose("down"),
        "nostr:articles": { command: "vpx scripts/fetch-articles.ts", cache: false },
      },
    },
    server: {
      host: "127.0.0.1",
      strictPort: true,
    },
  },
  { tasks: false },
).withVue({});
