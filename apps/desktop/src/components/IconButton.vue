<script setup lang="ts">
import type { LucideIcon } from "@lucide/vue";
import Button from "primevue/button";

defineProps<{ icon: LucideIcon; label: string; primary?: boolean }>();
</script>

<template>
  <Button
    rounded
    :text="!primary"
    :severity="primary ? undefined : 'secondary'"
    :aria-label="label"
    :title="label"
  >
    <template #icon><component :is="icon" :size="18" /></template>
  </Button>
</template>

<style scoped>
button[aria-pressed="true"] {
  background: var(--p-highlight-background);
  color: var(--p-highlight-color);
}
</style>
