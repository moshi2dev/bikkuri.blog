import { ref, shallowRef, watch } from "vue";
import { articleListFilter, mergeArticle, type Article } from "./articles";
import { subscribeEvents } from "./nostr";

export function useLiveArticles(relayUrl: () => string) {
  const articles = shallowRef<Article[]>([]);
  const status = ref<"connecting" | "live" | "reconnecting">("connecting");
  const attempt = ref(0);
  const refresh = () => attempt.value++;

  watch(
    [relayUrl, attempt],
    ([url], previous, cleanup) => {
      if (url !== previous?.[0]) articles.value = [];
      status.value = "connecting";
      const controller = new AbortController();
      const { signal } = controller;
      let retry: ReturnType<typeof setTimeout> | undefined;
      let snapshot: Article[] = [];
      cleanup(() => {
        controller.abort();
        clearTimeout(retry);
      });

      function disconnected() {
        if (signal.aborted || retry !== undefined) return;
        status.value = "reconnecting";
        retry = setTimeout(refresh, 5_000);
      }

      void subscribeEvents(url, articleListFilter, signal, {
        onevent(event) {
          if (signal.aborted) return;
          snapshot = mergeArticle(snapshot, event);
          if (status.value === "live") articles.value = snapshot;
        },
        oneose() {
          if (signal.aborted || status.value !== "connecting") return;
          articles.value = snapshot;
          status.value = "live";
        },
        onclose: disconnected,
      }).catch(disconnected);
    },
    { immediate: true },
  );

  return { articles, status, refresh };
}
