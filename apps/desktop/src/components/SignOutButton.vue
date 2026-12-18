<script setup lang="ts">
import { LogOut } from "@lucide/vue";
import Button from "primevue/button";

defineProps<{ provider: string }>();
</script>

<template>
  <Button
    class="sign-out"
    outlined
    severity="secondary"
    rounded
    :aria-label="provider + 'からサインアウト'"
  >
    <LogOut />サインアウト
  </Button>
</template>
