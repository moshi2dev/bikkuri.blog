<script setup lang="ts">
import { ImageOff } from "@lucide/vue";
import { ref, watch } from "vue";

const props = defineProps<{ imageUrl?: string }>();
const failed = ref(false);
watch(
  () => props.imageUrl,
  () => (failed.value = false),
);
</script>

<template>
  <span class="cover" aria-hidden="true">
    <img
      v-if="imageUrl && !failed"
      :key="imageUrl"
      :src="imageUrl"
      alt=""
      width="1200"
      height="630"
      loading="lazy"
      decoding="async"
      referrerpolicy="no-referrer"
      @error="failed = true"
    />
    <ImageOff v-else :size="28" />
  </span>
</template>

<style scoped>
.cover {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 1200 / 630;
  overflow: hidden;
  border-radius: var(--p-border-radius-lg);
  background: var(--p-surface-200);
  color: var(--p-text-muted-color);
}
img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
