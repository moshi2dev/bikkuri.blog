<script setup lang="ts">
import logo from "../assets/providers/openai/logo.svg";
import AppLayout from "../components/AppLayout.vue";
import AuthCard from "../components/AuthCard.vue";
import ProviderButton from "../components/ProviderButton.vue";
import { canSignIn, signIn, signingIn, statusMessage } from "../lib/signIn";
import { sessionError } from "../lib/session";
</script>

<template>
  <AppLayout>
    <AuthCard title="サインイン">
      <ProviderButton
        class="auth-action"
        name="ChatGPT"
        :logo="logo"
        :disabled="!canSignIn || signingIn"
        @click="signIn"
      />
      <p v-if="statusMessage" role="status">{{ statusMessage }}</p>
      <p v-if="sessionError" role="alert">{{ sessionError }}</p>
    </AuthCard>
  </AppLayout>
</template>
