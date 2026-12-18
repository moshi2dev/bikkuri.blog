<script setup lang="ts">
import ActionBar from "./ActionBar.vue";
defineProps<{ title?: string; immersive?: boolean }>();
</script>

<template>
  <div class="page" :class="{ immersive }">
    <header v-if="!immersive">
      <ActionBar aria-label="ナビゲーション">
        <strong>bikkuri.blog</strong>
        <template #end><slot name="actions" /></template>
      </ActionBar>
    </header>
    <main>
      <h1 v-if="title">{{ title }}</h1>
      <slot />
    </main>
  </div>
</template>

<style scoped>
.page {
  min-height: 100dvh;
  padding: clamp(1rem, 4vw, 2rem);
  font:
    1rem/1.6 system-ui,
    sans-serif;
  color: var(--p-text-color);
  background: var(--p-surface-50);
  overflow-wrap: anywhere;
}
header,
main {
  margin-inline: auto;
}
.immersive {
  padding: 0;
}
.immersive main {
  max-width: none;
  margin: 0;
}
header {
  max-width: 58rem;
}
header :deep(.p-button) {
  font-size: 0.875rem;
}
header .bar {
  padding-block: 0.5rem 0.75rem;
  border-bottom: 1px solid var(--p-surface-300);
  border-radius: 0;
}
strong {
  font-size: clamp(1.1rem, 3.5vw, 1.375rem);
  font-weight: 750;
  letter-spacing: -0.04em;
}
main {
  max-width: 44rem;
  margin-block: clamp(1.5rem, 5vw, 3rem);
}
h1 {
  font-size: clamp(1.45rem, 4vw, 1.95rem);
  line-height: 1.3;
  margin: 0 0 1.35rem;
}
main :slotted([role="alert"]) {
  color: var(--p-red-700);
}
:root:not([data-tab-focus]) .page :deep(:is(:focus, .p-focus, .p-inputwrapper-focus)) {
  box-shadow: none;
  outline: none;
}
:root[data-tab-focus] .page :deep(:focus-visible) {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}
</style>
