import { defineConfig } from "@vizejs/vite-plugin/vite-plus";
import { fileURLToPath } from "node:url";

export default defineConfig(
  {
    // Vue の画面と公開用の環境変数はデスクトップ版と共用する。
    root: fileURLToPath(new URL("../desktop/", import.meta.url)),
    define: { "import.meta.env.BIKKURI_WEB": "true" },
    server: {
      port: 5176,
      strictPort: true,
      proxy: { "^/(auth|api)/": "http://127.0.0.1:8788" },
    },
    build: {
      outDir: fileURLToPath(new URL("./dist/", import.meta.url)),
      emptyOutDir: true,
    },
    run: {
      tasks: {
        dev: { command: "vp dev", cache: false },
        api: {
          command:
            "wrangler dev -c wrangler.jsonc -c ../auth/wrangler.jsonc --ip 127.0.0.1 --port 8788 --local",
          cache: false,
        },
        build: { command: "tsc --noEmit && vp build && wrangler deploy --dry-run", cache: false },
        deploy: { command: "vp build && wrangler deploy", cache: false },
      },
    },
  },
  { tasks: false },
).withVue({});
