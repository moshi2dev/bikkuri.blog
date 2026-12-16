<script setup lang="ts">
import { useTemplateRef } from "vue";

withDefaults(
  defineProps<{ type?: "button" | "submit"; variant?: "primary" | "icon" | "pill" | "danger" }>(),
  { type: "button" },
);
const element = useTemplateRef<HTMLButtonElement>("button");
defineExpose({ element });
</script>

<template>
  <button ref="button" :type="type" :class="variant"><slot /></button>
</template>

<style scoped>
button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  max-width: 100%;
  overflow-wrap: anywhere;
  min-height: 2.75rem;
  padding: 0.5rem 0.875rem;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface);
  color: inherit;
  font: inherit;
}
button:enabled {
  cursor: pointer;
}
button:enabled:hover {
  background: var(--surface-muted);
}
button:disabled {
  opacity: 0.6;
}
.icon,
.primary {
  flex: none;
  width: 2.75rem;
  padding: 0;
  border-radius: 50%;
  border-color: transparent;
}
.icon {
  color: var(--ink-muted);
  background: transparent;
}
.pill {
  min-height: 2.5rem;
  border-color: transparent;
  border-radius: 999px;
  background: var(--surface-muted);
}
.pill:enabled:hover,
.pill[aria-expanded="true"],
.icon[aria-pressed="true"] {
  background: var(--surface-active);
  color: var(--accent);
}
.primary {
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
