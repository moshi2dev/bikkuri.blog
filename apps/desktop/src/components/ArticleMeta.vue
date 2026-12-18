<script setup lang="ts">
import type { Article } from "../lib/articles";

defineProps<{ article: Article; showAuthor?: boolean }>();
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
    <code :aria-label="`記事ID: ${article.d || article.id}`">{{ article.d || article.id }}</code>
    <span v-if="showAuthor">公開鍵 <code>{{ article.pubkey }}</code></span>
  </small>
</template>

<style scoped>
small {
  display: grid;
  gap: 0.2rem;
  margin-top: 0.25rem;
  color: var(--p-text-muted-color);
}
code {
  font-size: 0.75rem;
  overflow-wrap: anywhere;
}
</style>
