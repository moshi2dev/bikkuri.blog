<script setup lang="ts">
import { ArrowRight } from "@lucide/vue";
import AppLayout from "../components/AppLayout.vue";
import AppButton from "../components/AppButton.vue";
import { canSignIn, signIn, signingIn, statusMessage } from "../lib/signIn";
import { sessionError } from "../lib/session";
</script>

<template>
  <AppLayout>
    <AppButton variant="wide" lang="en" :disabled="!canSignIn || signingIn" @click="signIn">
      <img src="../assets/providers/openai/logo.svg" alt="" width="24" height="24" />
      Sign in with ChatGPT
      <ArrowRight :size="17" :stroke-width="1.75" />
    </AppButton>
    <p v-if="statusMessage" role="status">{{ statusMessage }}</p>
    <p v-if="sessionError" role="alert">{{ sessionError }}</p>
  </AppLayout>
</template>
