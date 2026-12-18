import { defineConfig } from "@vizejs/vite-plugin/vite-plus";
import { fileURLToPath } from "node:url";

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
        dev: { command: "tauri dev", cache: false },
        build: {
          command: "tauri build",
          cache: {
            env: ["OSU_AUTH_URL"],
            // Cargo の中間ファイルを除外し、アプリの中身も含めて復元する。
            input: [{ auto: true }, "!dist/**", "!src-tauri/target/**"],
            output: [
              "dist/**",
              "src-tauri/target/release/bikkuri-blog-desktop",
              "src-tauri/target/release/bikkuri-blog-desktop.exe",
              "src-tauri/target/release/bundle/**",
            ],
          },
        },
        "install:macos": {
          command: "vp -C . exec tauri build --bundles app && vpx scripts/install-macos.ts",
          cache: false,
        },
        "anvil:up": compose("up -d"),
        "anvil:down": compose("down"),
        "nostr:articles": { command: "vpx scripts/fetch-articles.ts", cache: false },
        "nostr:seed": { command: "vpx scripts/seed-article-prompts.ts", cache: false },
        deploy: { command: "vpx scripts/deploy.ts", cache: false },
      },
    },
    server: {
      host: "127.0.0.1",
      strictPort: true,
    },
    build: {
      rolldownOptions: {
        input: [
          fileURLToPath(new URL("./index.html", import.meta.url)),
          fileURLToPath(new URL("./oauth-result.html", import.meta.url)),
        ],
      },
    },
  },
  { tasks: false },
).withVue({});
