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

export async function loadChatGptModels(): Promise<ChatGptModel[]> {
  const response = await fetch("/api/chatgpt/models");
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
