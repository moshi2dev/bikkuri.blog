<script setup lang="ts">
import { ChevronRight, Settings2 } from "@lucide/vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import VirtualScroller from "primevue/virtualscroller";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import AppLink from "./AppLink.vue";
import ArticleCover from "./ArticleCover.vue";
import ArticleMeta from "./ArticleMeta.vue";
import ArticleModelSettings from "./ArticleModelSettings.vue";
import IconButton from "./IconButton.vue";
import OpenInApp from "./OpenInApp.vue";
import { articleModel } from "../lib/articleModel";
import type { Article } from "../lib/articles";
import { relayUrl } from "../lib/relaySettings";
import { session } from "../lib/session";
import { useArticleOgp } from "../lib/useArticleOgp";
import { useLiveArticles } from "../lib/useLiveArticles";

const { articles, status, refresh } = useLiveArticles(() => relayUrl.value);
const modelDialog = ref(false);
const section = ref<HTMLElement | null>(null);
const columns = ref(1);
const itemSize = computed(() => (columns.value > 1 ? 288 : 480));
const visibleRange = ref({ first: 0, last: 0 });
const articleRows = computed(() => {
  const rows: Article[][] = [];
  for (let i = 0; i < articles.value.length; i += columns.value) {
    rows.push(articles.value.slice(i, i + columns.value));
  }
  return rows;
});
const visibleArticles = computed(() =>
  articleRows.value.slice(visibleRange.value.first, visibleRange.value.last).flat(),
);
const { cardFor, pending } = useArticleOgp(() => visibleArticles.value);
function onScrollIndexChange({ first, last }: { first: number; last: number }) {
  visibleRange.value = { first, last };
}
let resizeObserver: ResizeObserver | undefined;
watch(
  () => session.value.canRunPrompts,
  (allowed) => {
    if (allowed && !articleModel.value) modelDialog.value = true;
  },
  { immediate: true },
);
onMounted(() => {
  if (!section.value) return;
  const updateColumns = (width: number) => {
    columns.value = Math.min(2, Math.max(1, Math.floor((width + 12) / 268)));
  };
  updateColumns(section.value.clientWidth);
  resizeObserver = new ResizeObserver(([entry]) => {
    updateColumns(entry.contentRect.width);
  });
  resizeObserver.observe(section.value);
  visibleRange.value = { first: 0, last: 4 };
});
onBeforeUnmount(() => resizeObserver?.disconnect());
</script>

<template>
  <section ref="section" aria-label="記事">
    <div class="list-heading">
      <h1 id="article-list-title">記事一覧</h1>
      <div class="list-actions">
        <IconButton
          :icon="Settings2"
          label="記事生成モデルを変更"
          :disabled="!session.canRunPrompts"
          @click="modelDialog = true"
        />
        <Button
          type="button"
          severity="secondary"
          label="一覧を更新"
          :disabled="status === 'connecting'"
          @click="refresh"
        />
      </div>
    </div>
    <Dialog v-model:visible="modelDialog" modal header="記事生成モデルを選ぶ">
      <ArticleModelSettings />
      <template #footer>
        <Button type="button" label="閉じる" @click="modelDialog = false" />
      </template>
    </Dialog>
    <p v-if="status === 'reconnecting'" role="status">リレーに再接続します…</p>
    <p v-else-if="!articles.length" role="status">
      {{ status === "connecting" ? "記事を取得中…" : "記事はまだありません。" }}
    </p>
    <VirtualScroller
      v-if="articles.length"
      :items="articleRows"
      :item-size="itemSize"
      class="article-scroller"
      aria-label="記事一覧"
      @scroll-index-change="onScrollIndexChange"
    >
      <template #item="{ item: row }">
        <ol class="article-row" :class="{ 'single-column': columns === 1 }">
          <li v-for="article in row" :key="article.address">
            <AppLink
              :to="{ name: 'article', params: { address: article.address } }"
              :aria-label="article.title"
              class="article-link"
              severity="secondary"
              text
            >
              <ArticleCover
                :image-url="article.imageUrl"
                :ogp="cardFor(article.id)"
                :generating="pending.has(article.id)"
              />
              <span class="article-caption">
                <strong>{{ article.title }}</strong>
                <ChevronRight :size="18" aria-hidden="true" />
              </span>
            </AppLink>
            <div class="article-meta">
              <ArticleMeta :article="article" />
              <OpenInApp :address="article.address" :relay="relayUrl" />
            </div>
          </li>
        </ol>
      </template>
    </VirtualScroller>
  </section>
</template>

<style scoped>
section {
  max-width: 40rem;
  margin-inline: auto;
  margin-block: 1.5rem;
}
.list-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-block: 0.75rem;
}
h1 {
  margin: 0;
  font-size: 1.25rem;
}
.list-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.article-scroller {
  height: min(70vh, 60rem);
  margin-top: 0.5rem;
}
.article-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
  list-style: none;
  padding: 0;
  margin: 0;
  height: 100%;
}
.article-row.single-column {
  grid-template-columns: minmax(0, 1fr);
}
.article-row li {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}
.article-link {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  width: 100%;
  text-align: start;
  border-radius: var(--p-card-border-radius);
  flex: 1;
  min-height: 0;
}
.article-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin-inline: var(--p-button-padding-x);
}
.article-caption {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  justify-content: space-between;
  line-height: 1.4;
  min-block-size: 2lh;
}
.article-caption strong {
  display: -webkit-box;
  min-width: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.article-caption svg {
  flex: none;
}
</style>
