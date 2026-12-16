<script setup lang="ts">
import type { LucideIcon } from "@lucide/vue";
import { useTemplateRef } from "vue";

const { type = "button" } = defineProps<{
  type?: "button" | "submit";
  variant?: "primary" | "pill" | "danger";
  icon?: LucideIcon;
  label?: string;
}>();
const element = useTemplateRef<HTMLButtonElement>("button");
defineExpose({ element });
</script>

<template>
  <button ref="button" :type="type" :class="[variant, { icon }]" :aria-label="label" :title="label">
    <component v-if="icon" :is="icon" :size="18" />
    <slot />
  </button>
</template>

<style scoped>
button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  overflow-wrap: anywhere;
}
button:enabled {
  cursor: pointer;
}
button:where(:enabled:hover) {
  background: var(--surface-muted);
}
button:disabled {
  opacity: 0.6;
}
.icon {
  flex: none;
  width: 2.75rem;
  padding: 0;
  border-radius: 50%;
  border-color: transparent;
  color: var(--ink-muted);
  background: transparent;
}
.icon[aria-pressed="true"] {
  color: var(--accent);
  background: var(--surface-active);
}
.icon.primary {
  background: var(--ink);
  color: white;
}
.primary:enabled:hover {
  background: #353f54;
}
.danger {
  background: #8c304f;
  border-color: transparent;
  color: white;
}
.danger:enabled:hover {
  background: #70263f;
}
</style>
