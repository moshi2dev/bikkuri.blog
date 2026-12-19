<script setup lang="ts">
import { MonitorUp } from "@lucide/vue";
import { createDesktopLink } from "../lib/articleLinks";
import { isWeb } from "../lib/platform";
import AppLink from "./AppLink.vue";

defineProps<{ address: string; relay: string }>();
</script>

<template>
  <AppLink
    v-if="isWeb"
    :href="createDesktopLink(address, relay)"
    aria-label="アプリで開く"
    title="アプリで開く"
    size="small"
    text
  >
    <MonitorUp :size="16" aria-hidden="true" />
    <span>アプリで開く</span>
  </AppLink>
</template>

<style scoped>
span {
  white-space: nowrap;
}
@media (max-width: 42rem) {
  .compact span {
    display: none;
  }
}
</style>
