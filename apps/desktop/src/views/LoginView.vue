<script setup lang="ts">
import { ArrowRight } from "@lucide/vue";
import AppLayout from "../components/AppLayout.vue";
import AppButton from "../components/AppButton.vue";
import { canSignIn, signIn, signingIn, statusMessage } from "../lib/signIn";
import { sessionError } from "../lib/session";
</script>

<template>
  <AppLayout>
    <AppButton class="provider" lang="en" :disabled="!canSignIn || signingIn" @click="signIn">
      <img src="../assets/openai-blossom.svg" alt="" width="24" height="24" />
      Sign in with ChatGPT
      <ArrowRight :size="17" :stroke-width="1.75" />
    </AppButton>
    <p v-if="statusMessage" role="status">{{ statusMessage }}</p>
    <p v-if="sessionError" role="alert">{{ sessionError }}</p>
  </AppLayout>
</template>

<style scoped>
.provider {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: min(100%, 26rem);
  min-height: 3rem;
  text-align: start;
  font-weight: 650;
}

.provider svg {
  flex: none;
  margin-inline-start: auto;
  color: var(--ink-muted);
}

img {
  flex: none;
  object-fit: contain;
}
</style>
