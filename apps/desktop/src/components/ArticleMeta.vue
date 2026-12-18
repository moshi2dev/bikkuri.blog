<script setup lang="ts">
import type { Article } from "../lib/articles";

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
    ·
    <span :title="article.pubkey">
      {{ article.pubkey.slice(0, 6) }}…{{ article.pubkey.slice(-4) }}
    </span>
  </small>
</template>

<style scoped>
small {
  display: block;
  margin-top: 0.25rem;
  color: var(--p-text-muted-color);
}
</style>
