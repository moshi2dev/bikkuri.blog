<script setup lang="ts">
import { ref, useTemplateRef, watch } from "vue";

const dock = useTemplateRef("dock");
const height = ref(0);

watch(dock, (element, _, onCleanup) => {
  if (!element) return;
  const resize = () => (height.value = element.offsetHeight);
  const observer = new ResizeObserver(resize);
  resize();
  observer.observe(element);
  onCleanup(() => observer.disconnect());
});
</script>

<template>
  <div class="dock-space" :style="{ '--chat-dock-height': `${height}px` }">
    <div ref="dock" class="chat-dock"><slot /></div>
  </div>
</template>

<style scoped>
.dock-space {
  --chat-dock-bottom: max(1rem, env(safe-area-inset-bottom));
  height: calc(var(--chat-dock-height) + var(--chat-dock-bottom) + 0.75rem);
}
.chat-dock {
  position: fixed;
  z-index: 2;
  inset-inline: 0;
  bottom: var(--chat-dock-bottom);
  width: min(calc(100% - 2rem), 44rem);
  margin-inline: auto;
}
</style>
