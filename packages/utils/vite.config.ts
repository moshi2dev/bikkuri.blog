import { defineConfig } from "vite-plus";

export default defineConfig({
  run: {
    tasks: {
      dev: { command: "vp pack --watch", cache: false },
      build: { command: "vp pack", cache: { output: ["dist/**"] } },
    },
  },
  pack: {
    dts: {
      generator: "tsrs",
    },
    exports: true,
  },
});
