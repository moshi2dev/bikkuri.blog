import { defineConfig } from "@playwright/test";

const port = 5184;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `vp -C apps/web build && vp -C apps/web preview --host 127.0.0.1 --port ${port} --bypass-lock`,
    url: baseURL,
  },
});
