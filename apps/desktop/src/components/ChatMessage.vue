<script setup lang="ts">
import Chip from "primevue/chip";
import AppLink from "./AppLink.vue";
import type { ArticleChatMessage } from "../lib/articleDocument";

defineProps<{ message: ArticleChatMessage }>();
</script>

<template>
  <li v-if="message.role === 'user'" class="question" aria-label="あなた">
    <Chip class="bubble" :label="message.content" />
  </li>
  <li v-else>
    <iframe class="article-preview" :srcdoc="message.preview" sandbox="" title="生成された記事" />
    <ul v-if="message.citations?.length" class="sources" aria-label="出典">
      <li v-for="citation in message.citations" :key="`${citation.startIndex}:${citation.url}`">
        <AppLink
          :href="citation.url"
          target="_blank"
          rel="noopener noreferrer"
          severity="secondary"
          text
        >
          {{ citation.title || citation.url }}
        </AppLink>
      </li>
    </ul>
  </li>
</template>

<style scoped>
.question {
  margin-block: 1.5rem;
  text-align: end;
}
.bubble {
  max-width: 85%;
  white-space: pre-wrap;
  text-align: start;
}
.article-preview {
  display: block;
  width: 100%;
  height: clamp(25rem, 72vh, 44rem);
  border: 1px solid var(--p-surface-300);
  border-radius: var(--p-card-border-radius);
  background: var(--p-surface-0);
}
.sources {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  padding: 0;
  list-style: none;
}
</style>
