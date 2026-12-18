<script setup lang="ts">
import logo from "../assets/providers/openai/logo.svg";
import AuthCard from "../components/AuthCard.vue";
import AuthLayout from "../components/AuthLayout.vue";
import ProviderButton from "../components/ProviderButton.vue";
import { canSignIn, signIn, signingIn } from "../lib/signIn";
</script>

<template>
  <AuthLayout>
    <template #intro>
      <h1 class="auth-hero-title">ブログであなたを、<br />びっくりさせる</h1>
    </template>
    <AuthCard>
      <ProviderButton
        name="ChatGPT"
        label="ChatGPTで続ける"
        :logo="logo"
        size="large"
        primary
        :loading="signingIn"
        :disabled="!canSignIn || signingIn"
        @click="signIn"
      />
    </AuthCard>
  </AuthLayout>
</template>
