<script setup lang="ts">
import ActionBar from "./ActionBar.vue";
import BikkuriBangIcon from "./BikkuriBangIcon.vue";
import Button from "primevue/button";
import { onUnmounted, ref, watch } from "vue";
import { useBikkuriBang } from "../composables/useBikkuriBang";
import { bangPrices } from "../lib/tip";

const props = defineProps<{ articleId: string }>();

const {
  chain,
  local,
  amoy,
  recipient,
  currency,
  connected,
  pending,
  count,
  queuedTotal,
  tipMessage,
  transaction,
  confirmedTipVersion,
  readArticleTipBreakdown,
  add,
  leaveArticle,
} = useBikkuriBang();
const confirmed = ref<Awaited<ReturnType<typeof readArticleTipBreakdown>>>();
const tipCountFailed = ref(false);

watch(
  [() => props.articleId, confirmedTipVersion],
  async ([articleId], [previousArticleId], onCleanup) => {
    if (!chain) return;
    if (previousArticleId !== articleId) confirmed.value = undefined;
    tipCountFailed.value = false;
    let current = true;
    onCleanup(() => {
      current = false;
    });
    try {
      const result = await readArticleTipBreakdown(articleId);
      if (current) confirmed.value = result;
    } catch {
      if (!current) return;
      confirmed.value = undefined;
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
    <p v-else-if="recipient">
      {{ local ? "Anvil（開発用）" : amoy ? "Polygon Amoy（テストネット）" : "Polygon" }} で
      {{ recipient }} に送金します。
    </p>
    <p v-if="chain">送金者の nostr 公開鍵と記事のイベント ID が取引とともに公開されます。</p>
    <div class="bang-options" role="group" aria-label="びっくりバンの金額">
      <Button
        v-for="{ name, color, amount } in bangPrices"
        :key="name"
        severity="secondary"
        :label="`${amount} ${currency}`"
        :aria-label="`${name}のびっくりバン ${amount} ${currency}`"
        :disabled="!chain || pending || !connected || !recipient"
        @click="add(articleId, amount)"
      >
        <template #icon><BikkuriBangIcon :color="color" /></template>
      </Button>
    </div>
    <div v-if="confirmed" class="bang-counts" role="status" aria-label="送金済みのびっくりバン">
      <span
        v-for="{ name, color, amount, count: times } in confirmed.colors"
        :key="name"
        class="bang-count"
        role="img"
        :aria-label="`${name}のびっくりバン ${times} 個`"
        :title="`${amount} ${currency}`"
      >
        <BikkuriBangIcon :color="color" />{{ times }}
      </span>
      <span
        v-if="confirmed.other > 0n || confirmed.total === 0n || confirmed.historyFailed"
        class="bang-count"
        role="img"
        :aria-label="`びっくりバン ${confirmed.historyFailed ? confirmed.total : confirmed.other} 個`"
      >
        <BikkuriBangIcon />{{ confirmed.historyFailed ? confirmed.total : confirmed.other }}
      </span>
      <span v-if="confirmed.historyFailed">色ごとの個数を取得できませんでした。</span>
    </div>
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

<style scoped>
.bang-options,
.bang-counts,
.bang-count {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
}

.bang-options,
.bang-counts {
  gap: 0.5rem;
}
</style>
