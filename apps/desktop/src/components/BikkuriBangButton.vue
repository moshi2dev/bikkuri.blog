<script setup lang="ts">
import ActionBar from "./ActionBar.vue";
import Button from "primevue/button";
import { onUnmounted, ref, watch } from "vue";
import { useBikkuriBang } from "../composables/useBikkuriBang";
import { formatArticleTipCount } from "../lib/tip";

const props = defineProps<{ articleId: string }>();

const {
  chain,
  local,
  amoy,
  recipient,
  amount,
  currency,
  connected,
  pending,
  count,
  queuedTotal,
  tipMessage,
  transaction,
  confirmedTipVersion,
  readArticleTipCount,
  add,
  leaveArticle,
} = useBikkuriBang();
const articleTipCount = ref<bigint>();
const tipCountFailed = ref(false);

watch(
  [() => props.articleId, confirmedTipVersion],
  async ([articleId], [previousArticleId], onCleanup) => {
    if (!chain) return;
    if (previousArticleId !== articleId) articleTipCount.value = undefined;
    tipCountFailed.value = false;
    let current = true;
    onCleanup(() => {
      current = false;
    });
    try {
      const confirmed = await readArticleTipCount(articleId);
      if (current) articleTipCount.value = confirmed;
    } catch {
      if (!current) return;
      articleTipCount.value = undefined;
      tipCountFailed.value = true;
    }
  },
  { immediate: true },
);

onUnmounted(leaveArticle);
</script>

<template>
  <ActionBar aria-label="びっくりバン">
    <p v-if="!chain" role="alert">
      VITE_TIP_NETWORK に polygon、amoy、anvil のいずれかを指定してください。
    </p>
    <p v-else-if="local">
      Anvil（開発用）で 1 回あたり {{ amount }} 模擬 JPYC を {{ recipient }} に送金します。
    </p>
    <p v-else-if="recipient && amount">
      {{ amoy ? "Polygon Amoy（テストネット）" : "Polygon" }} で 1 回あたり {{ amount }}
      {{ currency }} を {{ recipient }} に送金します。
    </p>
    <p v-if="chain">送金者の nostr 公開鍵と記事のイベント ID が取引とともに公開されます。</p>
    <Button severity="secondary" :disabled="pending || !connected" @click="add(articleId)"
      >びっくりバン</Button
    >
    <span v-if="articleTipCount !== undefined" role="status">
      <span role="img" :aria-label="`びっくりバン ${articleTipCount} 個`">
        {{ formatArticleTipCount(articleTipCount) }}
      </span>
    </span>
    <p v-else-if="tipCountFailed" role="status">びっくりバンの個数を取得できませんでした。</p>
    <p v-if="count && queuedTotal" role="status">
      送金待ち {{ count }} 回分（{{ queuedTotal }} {{ currency }}）
    </p>
    <p v-else-if="count" role="status">投げ銭の設定を確認してください。</p>
    <p v-if="chain && !connected">「アカウント」→「設定」でウォレットを接続してください。</p>
    <p v-if="tipMessage" role="status">{{ tipMessage }}</p>
    <p v-if="transaction">トランザクション: {{ transaction }}</p>
  </ActionBar>
</template>
