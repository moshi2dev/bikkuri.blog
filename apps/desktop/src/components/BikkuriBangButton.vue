<script setup lang="ts">
import BikkuriBangIcon from "./BikkuriBangIcon.vue";
import ComposerCard from "./ComposerCard.vue";
import Button from "primevue/button";
import RadioButton from "primevue/radiobutton";
import { computed, onUnmounted, ref, useId, watch } from "vue";
import { useBikkuriBang } from "../composables/useBikkuriBang";
import { bangPrices } from "../lib/tip";

const props = defineProps<{ articleId: string }>();
const priceGroupId = useId();
const selectedAmount = ref<(typeof bangPrices)[number]["amount"]>(bangPrices[0].amount);
const selectedColor = computed(
  () => bangPrices.find(({ amount }) => amount === selectedAmount.value)?.color,
);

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
const canAdd = computed(() => !!chain && !pending.value && connected.value && !!recipient);
const confirmed = ref<Awaited<ReturnType<typeof readArticleTipBreakdown>>>();
const showTipCounts = computed(() => (confirmed.value?.total ?? 0n) > 10n);
const uncoloredCount = computed(() => {
  const result = confirmed.value;
  return result?.historyFailed ? result.total : (result?.other ?? 0n);
});
const tipCountFailed = ref(false);

function addSelectedTip() {
  if (canAdd.value) add(props.articleId, selectedAmount.value);
}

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
  <section class="bang-section" aria-label="びっくりバン">
    <ComposerCard actions-label="びっくりバンの操作" @submit="addSelectedTip">
      <fieldset class="bang-prices">
        <legend>びっくりバンの金額</legend>
        <div class="bang-options">
          <div v-for="{ name, color, amount } in bangPrices" :key="amount" class="bang-option">
            <RadioButton
              v-model="selectedAmount"
              :input-id="`${priceGroupId}-${amount}`"
              :name="priceGroupId"
              :value="amount"
              :aria-label="`${name} ${amount} ${currency}`"
            />
            <label :for="`${priceGroupId}-${amount}`">
              <BikkuriBangIcon :color="color" />{{ amount }} {{ currency }}
            </label>
          </div>
        </div>
      </fieldset>
      <p v-if="!chain" role="alert">
        VITE_TIP_NETWORK に polygon、amoy、anvil のいずれかを指定してください。
      </p>
      <p v-else-if="recipient" class="bang-note">
        {{ local ? "Anvil（開発用）" : amoy ? "Polygon Amoy（テストネット）" : "Polygon" }} で
        {{ recipient }} に送金します。
      </p>
      <p v-if="chain" class="bang-note">
        送金者の nostr 公開鍵と記事のイベント ID が取引とともに公開されます。
      </p>
      <p v-if="chain && !connected" class="bang-note">
        「アカウント」→「設定」でウォレットを接続してください。
      </p>
      <template #actions>
        <Button type="submit" rounded label="びっくりバン" :disabled="!canAdd">
          <template #icon><BikkuriBangIcon :color="selectedColor" /></template>
        </Button>
      </template>
    </ComposerCard>
    <div
      v-if="confirmed && confirmed.total > 0n"
      class="bang-counts"
      :class="{ 'bang-icons': !showTipCounts }"
      role="status"
      aria-label="送金済みのびっくりバン"
    >
      <span
        v-for="{ name, color, amount, count: times } in confirmed.colors"
        :key="name"
        class="bang-count"
        role="img"
        :aria-label="`${name}のびっくりバン ${times} 個`"
        :title="`${amount} ${currency}`"
      >
        <BikkuriBangIcon
          v-for="icon in showTipCounts ? 1 : Number(times)"
          :key="icon"
          :color="color"
        />
        <span v-if="showTipCounts">{{ times }}</span>
      </span>
      <span
        v-if="uncoloredCount > 0n"
        class="bang-count"
        role="img"
        :aria-label="`びっくりバン ${uncoloredCount} 個`"
      >
        <BikkuriBangIcon v-for="icon in showTipCounts ? 1 : Number(uncoloredCount)" :key="icon" />
        <span v-if="showTipCounts">{{ uncoloredCount }}</span>
      </span>
      <span v-if="confirmed.historyFailed">色ごとの個数を取得できませんでした。</span>
    </div>
    <p v-else-if="tipCountFailed" role="status">びっくりバンの個数を取得できませんでした。</p>
    <p v-if="count && queuedTotal" role="status">
      送金待ち {{ count }} 回分（{{ queuedTotal }} {{ currency }}）
    </p>
    <p v-else-if="count" role="status">投げ銭の設定を確認してください。</p>
    <p v-if="tipMessage" role="status">{{ tipMessage }}</p>
    <p v-if="transaction">トランザクション: {{ transaction }}</p>
  </section>
</template>

<style scoped>
.bang-section {
  display: grid;
  gap: 0.5rem;
}

.bang-section p {
  margin: 0;
}

.bang-section [role="alert"] {
  color: var(--p-red-700);
}

.bang-note {
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

.bang-section :deep(.p-toolbar) {
  justify-content: flex-start;
  margin-block-start: 0.5rem;
}

.bang-prices {
  min-inline-size: 0;
  margin: 0;
  border: 0;
  padding: 0;
}

.bang-prices legend {
  padding: 0;
  font-weight: 650;
}

.bang-options,
.bang-option,
.bang-option label,
.bang-counts,
.bang-count {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.bang-options,
.bang-counts {
  flex-wrap: wrap;
  gap: 0.5rem 0.75rem;
}

.bang-count {
  flex-wrap: wrap;
}

.bang-icons,
.bang-icons .bang-count {
  gap: 0;
}

.bang-option label {
  min-height: 2rem;
  cursor: pointer;
}
</style>
