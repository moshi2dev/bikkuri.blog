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
    <template #icon><component :is="icon" /></template>
  </Button>
</template>
