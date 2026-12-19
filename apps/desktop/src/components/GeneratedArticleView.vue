<script setup lang="ts">
import { shallowRef, useTemplateRef, watch, watchEffect } from "vue";
import AppLink from "./AppLink.vue";
import type { ArticleBlock, GeneratedArticle } from "../lib/articleDocument";
import { articleFrame } from "../lib/articlePreview";
import { listenForExternalLinks } from "../lib/externalLinks";

const props = defineProps<{ article: GeneratedArticle; building: boolean }>();
const frame = useTemplateRef("frame");
const content = shallowRef<Document>();
let appended = 0;
let renderedBlocks: ArticleBlock[] | undefined;

function load() {
  appended = 0;
  content.value = frame.value?.contentDocument ?? undefined;
}

watch(content, (doc, _, cleanup) => {
  if (doc) cleanup(listenForExternalLinks(doc, true));
});

watchEffect(() => {
  const doc = content.value;
  const root = doc?.getElementById("article-content");
  const style = doc?.getElementById("article-style");
  const progress = doc?.querySelector<HTMLElement>("body > #article-progress");
  if (!root || !style || !progress) return;
  if (style.textContent !== props.article.css) style.textContent = props.article.css;
  if (renderedBlocks !== props.article.blocks || appended > props.article.blocks.length) {
    root.replaceChildren();
    appended = 0;
    renderedBlocks = props.article.blocks;
  }
  for (const block of props.article.blocks.slice(appended)) {
    root.insertAdjacentHTML("beforeend", block.html);
    appended++;
  }
  progress.hidden = !props.building;
  if (props.building) progress.style.removeProperty("display");
  else progress.style.setProperty("display", "none", "important");
});
</script>

<template>
  <div class="article-stage">
    <iframe
      ref="frame"
      class="article-preview"
      :srcdoc="articleFrame"
      sandbox="allow-same-origin"
      title="生成された記事"
      @load="load"
    />
    <ul v-if="article.citations.length" class="sources" aria-label="出典">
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
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  height: 100%;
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
</style>
