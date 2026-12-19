import { mutationOptions, queryOptions } from "@tanstack/vue-query";
import { getArticle } from "./articles";
import { changeTipRecipient, deleteArticle, publishArticle } from "./author";
import { connectRelay } from "./nostr";

const relayOptions = {
  // オフラインでもローカルリレーを利用できる。
  networkMode: "always",
  retry: false,
} as const;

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
  mutationFn: publishArticle,
});

export const changeTipRecipientMutation = mutationOptions({
  ...relayOptions,
  mutationKey: ["articles", "tip-recipient"],
  mutationFn: changeTipRecipient,
});

export const deleteArticleMutation = mutationOptions({
  ...relayOptions,
  mutationKey: ["articles", "delete"],
  mutationFn: deleteArticle,
});
