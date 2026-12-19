<script setup lang="ts">
import logo from "../assets/providers/openai/logo.svg";
import { ArrowRight, Download, KeyRound } from "@lucide/vue";
import Button from "primevue/button";
import { isWeb } from "../lib/platform";
import AppLink from "../components/AppLink.vue";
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
      <template v-if="isWeb">
        <p v-if="$route.query.error" role="alert">認証に失敗しました。もう一度お試しください。</p>
        <Button size="large" fluid :loading="signingIn" @click="signIn">
          <KeyRound :size="20" />部内アカウントでログイン<ArrowRight :size="18" />
        </Button>
        <AppLink :to="{ name: 'download' }" severity="secondary" fluid class="download-link">
          <Download :size="16" aria-hidden="true" />アプリをインストール
        </AppLink>
      </template>
      <ProviderButton
        v-else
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

<style scoped>
p {
  margin: 0 0 1rem;
  color: var(--p-red-700);
}
.download-link {
  margin-block-start: 0.75rem;
}
</style>
