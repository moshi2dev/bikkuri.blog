import { ref } from "vue";
import { ai, type Model } from "./ai";

const key = "bikkuri.article-generation-model";
export const articleModel = ref(
  typeof window === "undefined" ? "" : (window.localStorage.getItem(key) ?? ""),
);
let catalog: Promise<Model[]> | undefined;

export function selectArticleModel(model: string) {
  window.localStorage.setItem(key, model);
  articleModel.value = model;
}

export function listArticleModels(refresh = false) {
  if (refresh || !catalog) {
    catalog = ai.listModels().catch((cause: unknown) => {
      catalog = undefined;
      throw cause;
    });
  }
  return catalog;
}

export function selectedArticleModel(models: Model[]) {
  const selected = articleModel.value;
  return selected && models.some(({ slug }) => slug === selected) ? selected : undefined;
}
