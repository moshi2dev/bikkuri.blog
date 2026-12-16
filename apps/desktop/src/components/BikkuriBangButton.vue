<script setup lang="ts">
import Button from "primevue/button";
import type { useWallet } from "../lib/useWallet";

const props = defineProps<{ wallet: ReturnType<typeof useWallet> }>();
const { chain, local, amoy, amount, recipient, currency, pending, connected, sending, message, transaction, count, queuedTotal, connectWallet, disconnectWallet, add } = props.wallet;
</script>

<template>
  <section class="controls" aria-label="ウォレット">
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
    <Button severity="secondary" outlined
      v-if="!connected"
      :disabled="!chain || pending || sending"
      @click="connectWallet"
    >
      {{ local ? "テスト口座に接続" : "ウォレットを接続" }}
    </Button>
    <Button severity="secondary" outlined v-else :disabled="pending || sending" @click="disconnectWallet">
      {{ local ? "テスト口座を切断" : "ウォレットを変更" }}
    </Button>
    <Button severity="secondary" outlined :disabled="pending || !connected" @click="add">びっくりバン</Button>
    <p v-if="count && queuedTotal" role="status">
      送金待ち {{ count }} 回分（{{ queuedTotal }} {{ currency }}）
    </p>
    <p v-else-if="count" role="status">投げ銭の設定を確認してください。</p>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="transaction">トランザクション: {{ transaction }}</p>
  </section>
</template>
