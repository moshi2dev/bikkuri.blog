import { useQuery } from "@tanstack/vue-query";
import { computed, toValue, type MaybeRefOrGetter } from "vue";
import type { Article } from "./articles";
import { nostrPubkey } from "./author";

// d タグのない記事は同じアドレスで置き換えや削除ができないため、自分の記事として扱わない。
export function useOwnArticle(article: MaybeRefOrGetter<Article>) {
  const { data: pubkey } = useQuery({
    queryKey: ["nostr-pubkey"],
    queryFn: nostrPubkey,
    staleTime: Infinity,
  });
  return computed(() => {
    const { d, pubkey: author } = toValue(article);
    return d !== undefined && author === pubkey.value;
  });
}
