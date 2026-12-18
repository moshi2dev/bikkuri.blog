<script setup lang="ts">
import { ArrowRight } from "@lucide/vue";
import AppLayout from "../components/AppLayout.vue";
import AppLink from "../components/AppLink.vue";
import AuthCard from "../components/AuthCard.vue";

const { status } = defineProps<{ status: string }>();
const messages = new Map([
  ["connected", "ChatGPTに接続しました"],
  ["plan_usage_disabled", "ChatGPTのプラン利用を許可して再接続してください"],
  ["permission_not_granted", "ChatGPTへの接続が許可されませんでした"],
  ["expired_sign_in", "認証の有効期限が切れました"],
]);
const title = messages.get(status) ?? "認証に失敗しました";
</script>

<template>
  <AppLayout>
    <AuthCard :title="title">
      <AppLink href="bikkuri://open/" fluid>
        びっくりブログを開く<ArrowRight :size="18" />
      </AppLink>
    </AuthCard>
  </AppLayout>
</template>
