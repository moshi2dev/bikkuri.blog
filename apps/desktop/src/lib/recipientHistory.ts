import * as v from "valibot";
import { tipAddress } from "./tip";

const key = "bikkuri.tip-recipients";

export function loadRecipients(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? saved.filter((value) => v.is(tipAddress, value)) : [];
  } catch {
    return [];
  }
}

export function rememberRecipient(recipient: string | undefined) {
  if (!v.is(tipAddress, recipient)) return;
  const others = loadRecipients().filter((item) => item.toLowerCase() !== recipient.toLowerCase());
  try {
    localStorage.setItem(key, JSON.stringify([recipient, ...others]));
  } catch {
    // 履歴を保存できなくても投稿完了画面へ進む。
  }
}
