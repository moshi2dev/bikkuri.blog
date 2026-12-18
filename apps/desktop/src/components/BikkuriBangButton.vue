<script setup lang="ts">
import BikkuriBangIcon from "./BikkuriBangIcon.vue";
import Button from "primevue/button";
import RadioButton from "primevue/radiobutton";
import { computed, onUnmounted, ref, useId, watch } from "vue";
import { useBikkuriBang } from "../composables/useBikkuriBang";
import type { Article } from "../lib/articles";
import { bangPrices } from "../lib/tip";

const props = defineProps<{ article: Article }>();
const priceGroupId = useId();
const selectedAmount = ref<(typeof bangPrices)[number]["amount"]>(bangPrices[0].amount);
const selectedColor = computed(
  () => bangPrices.find(({ amount }) => amount === selectedAmount.value)?.color,
);

const {
  chain,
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
const canAdd = computed(
  () =>
    !!chain &&
    !pending.value &&
    connected.value &&
    !!props.article.tipKey &&
    !!props.article.tipRecipient,
);
const confirmed = ref<Awaited<ReturnType<typeof readArticleTipBreakdown>>>();
const showTipCounts = computed(() => (confirmed.value?.total ?? 0n) > 10n);
const uncoloredCount = computed(() => {
  const result = confirmed.value;
  return result?.historyFailed ? result.total : (result?.other ?? 0n);
});
const tipCountFailed = ref(false);

function addSelectedTip() {
  if (canAdd.value) add(props.article, selectedAmount.value);
}

watch(
  [() => props.article.tipKey, () => props.article.tipRecipient, confirmedTipVersion],
  async ([key, recipient], [previousKey, previousRecipient], onCleanup) => {
    if (key !== previousKey || recipient !== previousRecipient) {
      confirmed.value = undefined;
      if (previousKey) leaveArticle();
    }
    tipCountFailed.value = false;
    if (!chain || !key || !recipient) return;
    let current = true;
    onCleanup(() => {
      current = false;
    });
    try {
      const result = await readArticleTipBreakdown(key);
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
    <form class="bang-controls" @submit.prevent="addSelectedTip">
      <Button type="submit" size="small" label="びっくりバン" :disabled="!canAdd">
        <template #icon>
          <BikkuriBangIcon class="bang-price-icon" :color="selectedColor" />
        </template>
      </Button>
      <fieldset class="bang-prices" aria-label="びっくりバンの金額">
        <div class="bang-options">
          <div v-for="{ name, color, amount } in bangPrices" :key="amount" class="bang-option">
            <RadioButton
              v-model="selectedAmount"
              :input-id="`${priceGroupId}-${amount}`"
              :name="priceGroupId"
              :value="amount"
              :aria-label="`${name} ${amount} JPYC`"
              size="small"
            />
            <label :for="`${priceGroupId}-${amount}`">
              <BikkuriBangIcon class="bang-price-icon" :color="color" />{{ amount }} JPYC
            </label>
          </div>
        </div>
      </fieldset>
    </form>
    <p v-if="!article.tipKey" role="status">記事の識別子がないため、びっくりバンを送れません。</p>
    <small v-else-if="article.tipRecipient">送金先 <code>{{ article.tipRecipient }}</code></small>
    <p v-else role="status">この記事には有効な送金先が設定されていません。</p>
    <p v-if="!chain" role="alert">
      VITE_TIP_NETWORK に polygon、amoy、anvil のいずれかを指定してください。
    </p>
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
        :title="`${amount} JPYC`"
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
      送金待ち {{ count }} 回分（{{ queuedTotal }} JPYC）
    </p>
    <p v-else-if="count" role="status">投げ銭の設定を確認してください。</p>
    <p v-if="tipMessage" role="status">{{ tipMessage }}</p>
    <details v-if="transaction" class="bang-transaction">
      <summary>取引ハッシュ</summary>
      <code>{{ transaction }}</code>
    </details>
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

.bang-prices {
  min-inline-size: 0;
  margin: 0;
  border: 0;
  padding: 0;
}

.bang-controls,
.bang-options,
.bang-option,
.bang-option label,
.bang-counts,
.bang-count {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.bang-controls,
.bang-options,
.bang-counts {
  flex-wrap: wrap;
  gap: 0.5rem 0.75rem;
}

.bang-options {
  font-size: 0.875rem;
  column-gap: 0.5rem;
}

.bang-price-icon {
  width: 1rem;
  height: 1rem;
}

.bang-transaction {
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
}

.bang-transaction summary {
  cursor: pointer;
}

.bang-count {
  flex-wrap: wrap;
}

.bang-icons,
.bang-icons .bang-count {
  gap: 0;
}

.bang-option label {
  min-height: 1.75rem;
  white-space: nowrap;
  cursor: pointer;
}
</style>
