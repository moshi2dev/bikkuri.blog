<script setup lang="ts">
import type { Article } from "../lib/articles";
import InfoValue from "./InfoValue.vue";

defineProps<{ article: Article }>();
const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  dateStyle: "short",
  timeStyle: "short",
});
</script>

<template>
  <small>
    <time :datetime="article.updatedAt.toISOString()">
      {{ dateFormat.format(article.updatedAt) }}
    </time>
    <InfoValue label="著者の公開鍵" :value="article.pubkey" />
  </small>
</template>

<style scoped>
small {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--p-text-muted-color);
}
</style>
