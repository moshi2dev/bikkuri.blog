import type { App } from "vue";

export function useTabFocus(app: App) {
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  const root = document.documentElement;
  document.addEventListener(
    "keydown",
    (event) => {
      root.toggleAttribute("data-tab-focus", event.key === "Tab");
    },
    options,
  );
  document.addEventListener("pointerdown", () => root.removeAttribute("data-tab-focus"), options);
  app.onUnmount(() => {
    controller.abort();
    root.removeAttribute("data-tab-focus");
  });
}
