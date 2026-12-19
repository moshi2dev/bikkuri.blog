import { ref } from "vue";

const key = "bikkuri.article-chat-web-search";
export const webSearch = ref(
  typeof window !== "undefined" && window.localStorage.getItem(key) === "true",
);

export function toggleWebSearch() {
  webSearch.value = !webSearch.value;
  window.localStorage.setItem(key, String(webSearch.value));
}
