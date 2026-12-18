<script setup lang="ts">
import ActionBar from "./ActionBar.vue";
import Button from "primevue/button";
import { useBikkuriBang } from "../composables/useBikkuriBang";

const {
  chain,
  local,
  pending,
  connected,
  sending,
  walletMessage,
  connectWallet,
  disconnectWallet,
} = useBikkuriBang();
</script>

<template>
  <ActionBar aria-label="ウォレット">
    <Button
      v-if="!connected"
      severity="secondary"
      :disabled="!chain || pending || sending"
      @click="connectWallet"
    >
      {{ local ? "テスト口座に接続" : "ウォレットを接続" }}
    </Button>
    <Button v-else severity="secondary" :disabled="pending || sending" @click="disconnectWallet">
      {{ local ? "テスト口座を切断" : "ウォレットを変更" }}
    </Button>
    <p v-if="walletMessage" role="status">{{ walletMessage }}</p>
  </ActionBar>
</template>
