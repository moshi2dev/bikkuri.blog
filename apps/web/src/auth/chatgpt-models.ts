import { ref, onMounted, onScopeDispose } from "vue";

export interface ChatGptModel {
  slug: string;
  displayName: string;
}

function isModel(value: unknown): value is ChatGptModel {
  return (
    typeof value === "object" &&
    value !== null &&
    "slug" in value &&
    typeof value.slug === "string" &&
    "displayName" in value &&
    typeof value.displayName === "string"
  );
}

async function loadChatGptModels(signal: AbortSignal): Promise<ChatGptModel[]> {
  const response = await fetch("/api/chatgpt/models", { signal });
  if (!response.ok) throw new Error("ChatGPTのモデル一覧を取得できませんでした。");
  const data: unknown = await response.json();
  if (
    typeof data !== "object" ||
    data === null ||
    !("models" in data) ||
    !Array.isArray(data.models) ||
    !data.models.every(isModel)
  ) {
    throw new Error("ChatGPTのモデル一覧の形式が正しくありません。");
  }
  return data.models;
}

export function useChatGptModels() {
  const controller = new AbortController();
  onScopeDispose(() => controller.abort());
  const models = ref<ChatGptModel[]>([]);
  const model = ref("");
  const loadingModels = ref(false);
  const modelError = ref("");

  let initializedModel = false;
  async function refreshModels() {
    if (loadingModels.value) return;
    loadingModels.value = true;
    modelError.value = "";
    try {
      models.value = await loadChatGptModels(controller.signal);
      if (!initializedModel && models.value.length) {
        model.value = models.value[0].slug;
        initializedModel = true;
      } else if (!models.value.some(({ slug }) => slug === model.value)) {
        model.value = "";
      }
      if (!models.value.length) modelError.value = "利用できるChatGPTモデルがありません。";
    } catch (cause) {
      modelError.value = cause instanceof Error ? cause.message : "モデルを取得できませんでした。";
    } finally {
      loadingModels.value = false;
    }
  }

  onMounted(refreshModels);

  return { models, model, loadingModels, modelError, refreshModels };
}
