<script setup lang="ts">
import { ref } from "vue";
import { invoke, isTauri } from "@tauri-apps/api/core";

const message = ref("");
const pending = ref(false);

async function openPayment() {
  const recipient = import.meta.env.VITE_TIP_RECIPIENT_ADDRESS;
  const token = import.meta.env.VITE_JPYC_CONTRACT_ADDRESS;
  const amount = import.meta.env.VITE_TIP_AMOUNT_JPYC;
  const decimals = import.meta.env.VITE_JPYC_DECIMALS;
  if (!recipient || !token || !amount || !decimals) {
    message.value = "投げ銭の設定を確認してください。";
    return;
  }
  if (!isTauri()) {
    message.value = "デスクトップアプリから開いてください。";
    return;
  }
  pending.value = true;
  message.value = "";
  try {
    await invoke("open_payment", { recipient, token, amount, decimals });
    message.value = "ブラウザーでウォレットを選択してください。";
  } catch {
    message.value = "送金ページを開けませんでした。";
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <section>
    <button type="button" :disabled="pending" @click="openPayment">びっくりバン</button>
    <p v-if="message" role="status">{{ message }}</p>
  </section>
</template>
