import { ref } from "vue";
import { chatgpt, type Model } from "./chatgpt";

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
    catalog = chatgpt.listModels().catch((cause: unknown) => {
      catalog = undefined;
      throw cause;
    });
  }
  return catalog;
}
