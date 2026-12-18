export const ERROR_CODES = {
  ARTICLE_FAILED: "ARTICLE_FAILED",
  ARTICLE_KEY_FAILED: "ARTICLE_KEY_FAILED",
  ARTICLE_RELAY_FAILED: "ARTICLE_RELAY_FAILED",
  INVALID_ARTICLE: "INVALID_ARTICLE",
  INVALID_ARTICLE_IMAGE: "INVALID_ARTICLE_IMAGE",
  REQUEST_FAILED: "REQUEST_FAILED",
  MODEL_LIST_FAILED: "MODEL_LIST_FAILED",
  RESPONSE_FAILED: "RESPONSE_FAILED",
  PROMPT_ACCESS_REQUIRED: "PROMPT_ACCESS_REQUIRED",
  CREDENTIAL_REFRESH_FAILED: "CREDENTIAL_REFRESH_FAILED",
  INVALID_REQUEST: "INVALID_REQUEST",
  INVALID_MESSAGE: "INVALID_MESSAGE",
  CONVERSATION_TOO_LONG: "CONVERSATION_TOO_LONG",
  MESSAGE_COUNT_INVALID: "MESSAGE_COUNT_INVALID",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

const ERROR_MESSAGES: Record<ErrorCode, string> = {
  [ERROR_CODES.ARTICLE_FAILED]: "記事を投稿できませんでした。",
  [ERROR_CODES.ARTICLE_KEY_FAILED]:
    "署名鍵を利用できません。OS の資格情報ストアを確認してください。",
  [ERROR_CODES.ARTICLE_RELAY_FAILED]:
    "投稿を確認できませんでした。リレー URL と接続状態を確認してください。",
  [ERROR_CODES.INVALID_ARTICLE]: "タイトルとプロンプトを入力してください。",
  [ERROR_CODES.INVALID_ARTICLE_IMAGE]: "OGP画像にはHTTPまたはHTTPSのURLを入力してください。",
  [ERROR_CODES.REQUEST_FAILED]: "ChatGPT のリクエストに失敗しました。",
  [ERROR_CODES.MODEL_LIST_FAILED]: "ChatGPT のモデルを取得できませんでした。",
  [ERROR_CODES.RESPONSE_FAILED]: "ChatGPT が応答を完了できませんでした。",
  [ERROR_CODES.PROMPT_ACCESS_REQUIRED]: "ChatGPT のプラン利用を許可して再接続してください。",
  [ERROR_CODES.CREDENTIAL_REFRESH_FAILED]:
    "資格情報を更新できませんでした。アカウントを接続し直してください。",
  [ERROR_CODES.INVALID_REQUEST]: "リクエストの内容を確認してください。",
  [ERROR_CODES.INVALID_MESSAGE]: "各メッセージの role と本文の長さを確認してください。",
  [ERROR_CODES.CONVERSATION_TOO_LONG]: "会話が長すぎます。新しい会話を始めてください。",
  [ERROR_CODES.MESSAGE_COUNT_INVALID]: "メッセージは 1 件以上 40 件以下で送信してください。",
};

export function isErrorCode(code: string): code is ErrorCode {
  return Object.hasOwn(ERROR_MESSAGES, code);
}

export function getErrorMessage(error: unknown, fallback: ErrorCode) {
  const code =
    error instanceof Error ? error.message : typeof error === "string" ? error : fallback;
  return isErrorCode(code) ? ERROR_MESSAGES[code] : ERROR_MESSAGES[fallback];
}
