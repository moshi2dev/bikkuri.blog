<script setup lang="ts">
import { ImageOff, LoaderCircle } from "@lucide/vue";
import { computed, ref, watch } from "vue";
import type { OgpCard } from "../lib/articleOgp";
import { renderArticleOgp } from "../lib/renderArticleOgp";

const props = defineProps<{ imageUrl?: string; ogp?: OgpCard; generating?: boolean }>();
const failed = ref(false);
const source = computed(() => (props.ogp && renderArticleOgp(props.ogp)) ?? props.imageUrl);
watch(source, () => (failed.value = false));
</script>

<template>
  <span class="cover">
    <span v-if="generating" role="status" aria-label="OGP 画像を生成中">
      <LoaderCircle class="spinner" :size="28" aria-hidden="true" />
    </span>
    <img
      v-else-if="source && !failed"
      :key="source"
      :src="source"
      alt=""
      width="1200"
      height="630"
      loading="lazy"
      decoding="async"
      referrerpolicy="no-referrer"
      @error="failed = true"
    />
    <ImageOff v-else :size="28" aria-hidden="true" />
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
@media (prefers-reduced-motion: no-preference) {
  .spinner {
    animation: spin 0.8s linear infinite;
  }
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
