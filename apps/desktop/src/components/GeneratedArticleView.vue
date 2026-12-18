<script setup lang="ts">
import AppLink from "./AppLink.vue";
import { ref } from "vue";
import type { GeneratedArticle } from "../lib/articleDocument";

defineProps<{ article: GeneratedArticle }>();
const loaded = ref(false);
</script>

<template>
  <div class="article-stage" :class="{ loaded }">
    <iframe
      class="article-preview"
      :srcdoc="article.preview"
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      title="生成された記事"
      @load="loaded = true"
    />
    <ul v-if="article.citations?.length" class="sources" aria-label="出典">
      <li v-for="citation in article.citations" :key="`${citation.startIndex}:${citation.url}`">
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
  </div>
</template>

<style scoped>
.article-stage {
  position: relative;
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  min-height: 0;
  overflow: hidden;
}
.article-preview {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  background: var(--p-surface-0);
}
.sources {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin: 0;
  padding: 0.25rem 1rem;
  list-style: none;
}
@media (prefers-reduced-motion: no-preference) {
  .article-stage:not(.loaded) .article-preview {
    opacity: 0;
  }
  .loaded .article-preview {
    animation: assemble 850ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }
  .loaded::after {
    position: absolute;
    inset: 0;
    pointer-events: none;
    content: "";
    background:
      radial-gradient(ellipse at 35% 45%, #f4dcffb8, transparent 58%),
      radial-gradient(ellipse at 65% 65%, #bde9ff9c, transparent 62%);
    animation: shimmer 850ms ease-out both;
  }
  @keyframes assemble {
    from {
      opacity: 0;
      clip-path: inset(25% 13% 46% 13% round 2rem);
      filter: blur(10px);
      transform: translateY(1rem) scale(0.98);
    }
    to {
      opacity: 1;
      clip-path: inset(0 round 0);
    }
  }
  @keyframes shimmer {
    from {
      opacity: 0.8;
      transform: scale(0.75);
    }
    to {
      opacity: 0;
      transform: scale(1.2);
    }
  }
}
</style>
