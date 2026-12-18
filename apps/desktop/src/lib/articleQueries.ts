import { mutationOptions, queryOptions } from "@tanstack/vue-query";
import { invoke } from "@tauri-apps/api/core";
import { getArticle, listArticles } from "./articles";
import { connectRelay } from "./nostr";

const relayOptions = {
  // オフラインでもローカルリレーを利用できる。
  networkMode: "always",
  retry: false,
} as const;

export function articleListQuery(relayUrl: string) {
  return queryOptions({
    ...relayOptions,
    queryKey: ["articles", relayUrl],
    queryFn: () => listArticles(relayUrl),
    // 接続先の変更だけでは取得せず、初回表示と「一覧を更新」で取得する。
    enabled: false,
    // 接続先を戻したときに、前回の一覧を表示しない。
    gcTime: 0,
  });
}

export function articleQuery(relayUrl: string, address: string) {
  return queryOptions({
    ...relayOptions,
    queryKey: ["articles", relayUrl, address],
    queryFn: async () => (await getArticle(relayUrl, address)) ?? null,
    refetchOnWindowFocus: false,
  });
}

export const connectRelayMutation = mutationOptions({
  ...relayOptions,
  mutationFn: async (url: string) => (await connectRelay(url.trim())).url,
});

export const publishArticleMutation = mutationOptions({
  ...relayOptions,
  mutationKey: ["articles", "publish"],
  mutationFn: (post: { relayUrl: string; title: string; content: string; tipRecipient?: string }) =>
    invoke<string>("publish_article", post),
});
