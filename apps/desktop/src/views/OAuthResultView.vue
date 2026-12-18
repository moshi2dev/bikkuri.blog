<script setup lang="ts">
import { ArrowRight, Check, CircleAlert } from "@lucide/vue";
import AppLink from "../components/AppLink.vue";
import AuthCard from "../components/AuthCard.vue";
import AuthLayout from "../components/AuthLayout.vue";

const { status } = defineProps<{ status: string }>();
const connected = status === "connected";
const messages = new Map([
  ["plan_usage_disabled", "ChatGPTで利用を許可してください"],
  ["permission_not_granted", "ChatGPTの利用が許可されませんでした"],
  ["expired_sign_in", "時間が経ったため、もう一度お試しください"],
  ["cancelled", "接続をキャンセルしました"],
]);
const title = connected ? "準備ができました" : (messages.get(status) ?? "もう一度お試しください");
</script>

<template>
  <AuthLayout>
    <AuthCard :title="title" :positive="connected">
      <template #mark>
        <Check v-if="connected" :size="36" aria-hidden="true" />
        <CircleAlert v-else :size="32" aria-hidden="true" />
      </template>
      <AppLink href="bikkuri://open/" size="large" fluid>
        {{ connected ? "アプリを開く" : "アプリに戻る" }}<ArrowRight :size="18" />
      </AppLink>
    </AuthCard>
  </AuthLayout>
</template>
