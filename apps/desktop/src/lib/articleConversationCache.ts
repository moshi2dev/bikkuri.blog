import type { Message } from "./conversation";

const key = (id: string) => `bikkuri.article-conversation:${id}`;

export function readArticleConversation(id: string): Message[] {
  const saved = localStorage.getItem(key(id));
  return saved ? (JSON.parse(saved) as Message[]) : [];
}

export function saveArticleConversation(id: string, messages: Message[]) {
  localStorage.setItem(key(id), JSON.stringify(messages));
}

export function clearArticleConversation(id: string) {
  localStorage.removeItem(key(id));
}
