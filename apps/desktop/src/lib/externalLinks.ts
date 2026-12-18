import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { onMounted, onUnmounted } from "vue";

export function listenForExternalLinks(doc: Document, embedded = false) {
  function follow(event: MouseEvent) {
    if (event.button > 1 || event.defaultPrevented) return;
    const href = (event.target as Element | null)?.closest?.("a[href]")?.getAttribute("href");
    if (!href) return;
    let url: URL;
    try {
      url = new URL(href, doc.baseURI);
    } catch {
      return;
    }
    if (
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      url.username ||
      url.password ||
      (!embedded && url.origin === location.origin)
    )
      return;

    event.preventDefault();
    if (isTauri()) void openUrl(url.href).catch(() => {});
    else window.open(url.href, "_blank", "noopener,noreferrer");
  }
  doc.addEventListener("click", follow, true);
  doc.addEventListener("auxclick", follow, true);
  return () => {
    doc.removeEventListener("click", follow, true);
    doc.removeEventListener("auxclick", follow, true);
  };
}

export function useExternalLinks() {
  let stop: (() => void) | undefined;
  onMounted(() => {
    if (isTauri()) stop = listenForExternalLinks(document);
  });
  onUnmounted(() => stop?.());
}
