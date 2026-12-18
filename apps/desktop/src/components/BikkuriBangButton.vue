<script setup lang="ts">
import ActionBar from "./ActionBar.vue";
import Button from "primevue/button";
import { onUnmounted } from "vue";
import { useBikkuriBang } from "../composables/useBikkuriBang";

defineProps<{ articleId: string }>();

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
  add,
  leaveArticle,
} = useBikkuriBang();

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
    <p v-if="count && queuedTotal" role="status">
      送金待ち {{ count }} 回分（{{ queuedTotal }} {{ currency }}）
    </p>
    <p v-else-if="count" role="status">投げ銭の設定を確認してください。</p>
    <p v-if="chain && !connected">「アカウント」→「設定」でウォレットを接続してください。</p>
    <p v-if="tipMessage" role="status">{{ tipMessage }}</p>
    <p v-if="transaction">トランザクション: {{ transaction }}</p>
  </ActionBar>
</template>
