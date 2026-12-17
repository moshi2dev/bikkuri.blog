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
      fluid
      severity="secondary"
      outlined
      lang="en"
      :disabled="!canSignIn || signingIn"
      @click="signIn"
    >
      <img width="18" height="18" src="../assets/providers/openai/logo.svg" alt="" />
      Sign in with ChatGPT
      <ArrowRight :size="18" />
    </Button>
    <p v-if="statusMessage" role="status">{{ statusMessage }}</p>
    <p v-if="sessionError" role="alert">{{ sessionError }}</p>
  </AppLayout>
</template>
