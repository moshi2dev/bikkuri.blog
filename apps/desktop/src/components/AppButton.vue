<script setup lang="ts">
import type { LucideIcon } from "@lucide/vue";
import { useTemplateRef } from "vue";

const { type = "button" } = defineProps<{
  type?: "button" | "submit";
  variant?: "primary" | "pill" | "danger" | "wide";
  icon?: LucideIcon;
  label?: string;
}>();
const element = useTemplateRef<HTMLButtonElement>("button");
defineExpose({ element });
</script>

<template>
  <button
    class="button"
    ref="button"
    :type="type"
    :class="[variant, { icon }]"
    :aria-label="label"
    :title="label"
  >
    <component v-if="icon" :is="icon" />
    <slot />
  </button>
</template>
