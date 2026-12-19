import { ref, watch } from "vue";
import { articleModel } from "./articleModel";
import { generateArticleOgp, readArticleOgp, saveArticleOgp } from "./articleOgp";
import type { Article } from "./articles";
import { session } from "./session";

export function useArticleOgp(articles: () => readonly Article[] | undefined) {
  const cards = ref(readArticleOgp());
  const pending = ref(new Set<string>());
  const key = (id: string, model = articleModel.value) => JSON.stringify([id, model]);

  watch(
    [articles, articleModel, () => session.value.canRunPrompts],
    async ([list, model, allowed], _, cleanup) => {
      const missing =
        model && allowed ? (list ?? []).filter(({ id }) => !cards.value[key(id, model)]) : [];
      pending.value = new Set(missing.map(({ id }) => id));
      if (!missing.length) return;
      let active = true;
      cleanup(() => (active = false));
      try {
        const generated = await generateArticleOgp(model, missing);
        const updated = { ...readArticleOgp(), ...cards.value };
        for (const [index, card] of generated) updated[key(missing[index].id, model)] = card;
        if (active) cards.value = updated;
        saveArticleOgp(updated);
      } catch {
        // OGP の取得に失敗しても記事一覧は利用できる。
      } finally {
        if (active) pending.value = new Set();
      }
    },
    { immediate: true },
  );

  return { cardFor: (id: string) => cards.value[key(id)], pending };
}
