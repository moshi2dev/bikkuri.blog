<script setup lang="ts">
import { ArrowLeft, FileText } from "@lucide/vue";
import Popover from "primevue/popover";
import { useTemplateRef } from "vue";
import type { Article } from "../lib/articles";
import AppLink from "./AppLink.vue";
import ArticleCover from "./ArticleCover.vue";
import ArticleMeta from "./ArticleMeta.vue";
import ArticleTipPopover from "./ArticleTipPopover.vue";
import IconButton from "./IconButton.vue";

defineProps<{ article?: Article }>();
const source = useTemplateRef<InstanceType<typeof Popover>>("source");
</script>

<template>
  <div class="article-header">
    <div class="navigation">
      <AppLink to="/#article-list-title" severity="secondary" text aria-label="記事一覧に戻る">
        <ArrowLeft :size="19" aria-hidden="true" />
      </AppLink>
      <template v-if="article?.content">
        <IconButton :icon="FileText" label="元のプロンプトを表示" @click="source?.toggle($event)" />
        <Popover ref="source" aria-label="元のプロンプト">
          <pre class="source-prompt" tabindex="0">{{ article.content }}</pre>
        </Popover>
      </template>
    </div>
    <div v-if="article" class="identity">
      <ArticleCover v-if="article.imageUrl" class="cover" :image-url="article.imageUrl" />
      <div class="heading">
        <h1>{{ article.title }}</h1>
        <ArticleMeta :article="article" class="metadata" />
      </div>
    </div>
    <div class="actions">
      <ArticleTipPopover v-if="article" :key="article.id" :article="article" />
      <slot />
    </div>
  </div>
</template>

<style scoped>
.article-header {
  display: grid;
  grid-template-columns: minmax(min(15rem, 30%), 1fr) minmax(0, 3fr) minmax(min(15rem, 30%), 1fr);
  align-items: center;
  gap: 0.5rem;
}
.navigation {
  display: flex;
  justify-self: start;
}
.source-prompt {
  box-sizing: border-box;
  width: min(32rem, 75vw);
  max-height: 55dvh;
  margin: 0;
  overflow: auto;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  font: inherit;
}
.identity {
  grid-column: 2;
  justify-self: center;
  display: flex;
  align-items: center;
  min-width: 0;
  gap: 0.65rem;
}
.cover {
  flex: 0 0 clamp(2rem, 6vw, 5rem);
}
.heading {
  min-width: 0;
  text-align: center;
}
.heading h1 {
  margin: 0;
  font-size: clamp(0.95rem, 2.5vw, 1.3rem);
  line-height: 1.3;
}
.metadata {
  justify-content: center;
}
.actions {
  display: flex;
  grid-column: 3;
  justify-self: end;
}
@media (max-width: 42rem) {
  .article-header {
    grid-template-columns: auto minmax(0, 1fr) auto;
  }
  .identity {
    grid-area: 2 / 1 / 3 / -1;
  }
  .actions {
    grid-row: 1;
  }
}
@media (max-width: 30rem) {
  .article-header:has(.compact) .cover {
    display: none;
  }
  .heading h1 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
}
</style>
