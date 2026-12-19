import { isWeb } from "./platform";

export const ERROR_CODES = {
  WEB_SEARCH_FAILED: "WEB_SEARCH_FAILED",
  ARTICLE_FAILED: "ARTICLE_FAILED",
  TIP_RECIPIENT_CHANGE_FAILED: "TIP_RECIPIENT_CHANGE_FAILED",
  ARTICLE_DELETE_FAILED: "ARTICLE_DELETE_FAILED",
  ARTICLE_KEY_FAILED: "ARTICLE_KEY_FAILED",
  ARTICLE_RELAY_FAILED: "ARTICLE_RELAY_FAILED",
  INVALID_ARTICLE: "INVALID_ARTICLE",
  INVALID_TIP_RECIPIENT: "INVALID_TIP_RECIPIENT",
  INVALID_ARTICLE_RESULT: "INVALID_ARTICLE_RESULT",
  REQUEST_FAILED: "REQUEST_FAILED",
  MODEL_LIST_FAILED: "MODEL_LIST_FAILED",
  RESPONSE_FAILED: "RESPONSE_FAILED",
  RESPONSE_TIMEOUT: "RESPONSE_TIMEOUT",
  RESPONSE_OFFLINE: "RESPONSE_OFFLINE",
  RESPONSE_SESSION_EXPIRED: "RESPONSE_SESSION_EXPIRED",
  RESPONSE_MODEL_UNAVAILABLE: "RESPONSE_MODEL_UNAVAILABLE",
  RESPONSE_RATE_LIMITED: "RESPONSE_RATE_LIMITED",
  RESPONSE_SERVICE_UNAVAILABLE: "RESPONSE_SERVICE_UNAVAILABLE",
  PROMPT_ACCESS_REQUIRED: "PROMPT_ACCESS_REQUIRED",
  CREDENTIAL_REFRESH_FAILED: "CREDENTIAL_REFRESH_FAILED",
  INVALID_REQUEST: "INVALID_REQUEST",
  INVALID_MESSAGE: "INVALID_MESSAGE",
  CONVERSATION_TOO_LONG: "CONVERSATION_TOO_LONG",
  MESSAGE_COUNT_INVALID: "MESSAGE_COUNT_INVALID",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

const ERROR_MESSAGES: Record<ErrorCode, string> = {
  [ERROR_CODES.WEB_SEARCH_FAILED]: "Web 検索に失敗しました。時間をおいてから再試行してください。",
  [ERROR_CODES.ARTICLE_FAILED]: "記事を投稿できませんでした。",
  [ERROR_CODES.TIP_RECIPIENT_CHANGE_FAILED]: "送金先を変更できませんでした。",
  [ERROR_CODES.ARTICLE_DELETE_FAILED]: "記事を削除できませんでした。",
  [ERROR_CODES.ARTICLE_KEY_FAILED]: isWeb
    ? "署名鍵を利用できません。ブラウザのサイトデータの設定を確認してください。"
    : "署名鍵を利用できません。OS の資格情報ストアを確認してください。",
  [ERROR_CODES.ARTICLE_RELAY_FAILED]:
    "投稿を確認できませんでした。リレー URL と接続状態を確認してください。",
  [ERROR_CODES.INVALID_ARTICLE]: "タイトルと本文を入力してください。",
  [ERROR_CODES.INVALID_TIP_RECIPIENT]: "0x で始まる有効な送金先アドレスを入力してください。",
  [ERROR_CODES.INVALID_ARTICLE_RESULT]:
    "モデルから届いた記事データが不完全か、表示できない形式でした。",
  [ERROR_CODES.RESPONSE_TIMEOUT]: "モデルの応答が時間内に届きませんでした。",
  [ERROR_CODES.RESPONSE_OFFLINE]:
    "モデルに接続できませんでした。インターネット接続を確認してください。",
  [ERROR_CODES.RESPONSE_SESSION_EXPIRED]: isWeb
    ? "セッションが切れました。もう一度ログインしてください。"
    : "ChatGPTの接続が切れました。設定画面から再接続してください。",
  [ERROR_CODES.RESPONSE_MODEL_UNAVAILABLE]:
    "選んだモデルは現在利用できません。別のモデルを選んでください。",
  [ERROR_CODES.RESPONSE_RATE_LIMITED]:
    "モデルの利用上限に達しました。時間をおいてから再試行してください。",
  [ERROR_CODES.RESPONSE_SERVICE_UNAVAILABLE]: "モデルのサービスで一時的な問題が発生しました。",
  [ERROR_CODES.REQUEST_FAILED]: isWeb
    ? "リクエストに失敗しました。"
    : "ChatGPT のリクエストに失敗しました。",
  [ERROR_CODES.MODEL_LIST_FAILED]: isWeb
    ? "モデルを取得できませんでした。"
    : "ChatGPT のモデルを取得できませんでした。",
  [ERROR_CODES.RESPONSE_FAILED]: isWeb
    ? "モデルが応答を完了できませんでした。"
    : "ChatGPT が応答を完了できませんでした。",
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
