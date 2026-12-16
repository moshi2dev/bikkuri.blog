<script setup lang="ts">
import { ArrowRight } from "@lucide/vue";
import AppLayout from "../components/AppLayout.vue";
import Button from "primevue/button";
import { canSignIn, signIn, signingIn, statusMessage } from "../lib/signIn";
import { sessionError } from "../lib/session";
</script>

<template>
  <AppLayout>
    <Button
      class="provider"
      severity="secondary"
      outlined
      lang="en"
      :disabled="!canSignIn || signingIn"
      @click="signIn"
    >
      <img src="../assets/providers/openai/logo.svg" alt="" />
      Sign in with ChatGPT
      <ArrowRight />
    </Button>
    <p v-if="statusMessage" role="status">{{ statusMessage }}</p>
    <p v-if="sessionError" role="alert">{{ sessionError }}</p>
  </AppLayout>
</template>
