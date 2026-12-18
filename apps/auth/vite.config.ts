import { defineConfig } from "vite-plus";

export default defineConfig({
  run: {
    tasks: {
      dev: { command: "wrangler dev --ip 127.0.0.1 --port 8787", cache: false },
      build: {
        command: "tsc --noEmit && wrangler deploy --dry-run --outdir dist",
        cache: false,
      },
      deploy: { command: "wrangler deploy", cache: false },
    },
  },
});
