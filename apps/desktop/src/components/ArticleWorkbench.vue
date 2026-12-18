<script setup lang="ts">
import { Construction } from "@lucide/vue";

defineProps<{ busy: boolean }>();
</script>

<template>
  <div class="workbench" :aria-busy="busy" aria-label="記事の生成スペース" role="img">
    <div class="mark"><Construction :size="30" aria-hidden="true" /></div>
  </div>
</template>

<style scoped>
.workbench {
  display: grid;
  place-items: center;
  min-height: 0;
  background: radial-gradient(ellipse at center, var(--p-surface-100), transparent 62%);
}
.mark {
  display: grid;
  place-items: center;
  width: 5rem;
  aspect-ratio: 1;
  border: 1px dashed var(--p-surface-300);
  border-radius: var(--p-card-border-radius);
  color: var(--p-text-muted-color);
  background: repeating-linear-gradient(
    -45deg,
    transparent 0 0.4rem,
    var(--p-surface-100) 0.4rem 0.8rem
  );
}
</style>
