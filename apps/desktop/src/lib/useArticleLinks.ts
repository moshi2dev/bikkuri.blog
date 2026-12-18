import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { onMounted, onUnmounted, shallowRef, watch } from "vue";
import { useRouter } from "vue-router";
import { parseArticleLink } from "./articleLinks";
import { session } from "./session";

export function useArticleLinks() {
  const router = useRouter();
  const pending = shallowRef<ReturnType<typeof parseArticleLink>>();
  let stop: (() => void) | undefined;
  let disposed = false;

  function receive(urls: string[]) {
    for (const url of urls) {
      const article = parseArticleLink(url);
      if (article) {
        pending.value = article;
        break;
      }
    }
  }

  onMounted(async () => {
    if (!isTauri()) return;
    stop = await listen<string[]>("deep-link://new-url", ({ payload }) => receive(payload));
    if (disposed) return stop();
    const urls = await invoke<string[] | null>("plugin:deep-link|get_current");
    if (!disposed && urls && !pending.value) receive(urls);
  });
  onUnmounted(() => {
    disposed = true;
    stop?.();
  });
  watch([pending, () => session.value.connected], ([article, connected]) => {
    if (!article || !connected) return;
    pending.value = undefined;
    void router.push({
      name: "article",
      params: { address: article.address },
      query: { relay: article.relay },
    });
  });
}
