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
  gap: var(--space-sm);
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
  width: var(--control-size);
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
.primary {
  background: var(--ink);
}
.primary:enabled:hover {
  background: var(--primary-hover);
}
.danger {
  background: var(--danger);
  border-color: transparent;
}
.danger:enabled:hover {
  background: var(--danger-hover);
}
.primary,
.danger {
  color: var(--on-primary);
}

.wide {
  width: min(100%, 26rem);
  min-height: 3rem;
  text-align: start;
  font-weight: 650;
}

.wide :slotted(svg) {
  flex: none;
  margin-inline-start: auto;
  color: var(--ink-muted);
}
</style>
