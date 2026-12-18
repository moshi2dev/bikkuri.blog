<script setup lang="ts">
import { ChevronRight } from "@lucide/vue";
import Button from "primevue/button";
import AppLink from "./AppLink.vue";
import ArticleCover from "./ArticleCover.vue";
import ArticleMeta from "./ArticleMeta.vue";
import { onMounted, ref, shallowRef } from "vue";
import { listArticles, type Article } from "../lib/articles";
import { relayUrl } from "../lib/relaySettings";

const articles = shallowRef<Article[]>([]);
const listState = ref<"loading" | "ready" | "failed">("loading");

async function refresh() {
  listState.value = "loading";
  try {
    articles.value = await listArticles(relayUrl.value);
    listState.value = "ready";
  } catch {
    listState.value = "failed";
  }
}

onMounted(refresh);
</script>

<template>
  <section aria-label="記事">
    <div class="list-heading">
      <h1 id="article-list-title">記事一覧</h1>
      <Button
        type="button"
        severity="secondary"
        label="一覧を更新"
        :disabled="listState === 'loading'"
        @click="refresh"
      />
    </div>
    <p v-if="listState === 'loading'" role="status">記事を取得中…</p>
    <p v-else-if="listState === 'failed'" role="alert">記事を取得できませんでした。</p>
    <p v-else-if="!articles.length" role="status">記事はまだありません。</p>
    <ol v-if="articles.length">
      <li v-for="article in articles" :key="article.id">
        <AppLink
          :to="{ name: 'article', params: { address: article.address } }"
          :aria-labelledby="`article-title-${article.id}`"
          class="article-link"
          severity="secondary"
          text
        >
          <ArticleCover :image-url="article.imageUrl" />
          <span class="article-caption">
            <span>
              <strong :id="`article-title-${article.id}`">{{ article.title }}</strong>
              <ArticleMeta :article="article" />
            </span>
            <ChevronRight :size="18" aria-hidden="true" />
          </span>
        </AppLink>
      </li>
    </ol>
  </section>
</template>

<style scoped>
section {
  max-width: 40rem;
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
ol {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: 0.75rem;
  list-style: none;
  padding: 0;
  margin-block: 0.5rem;
}
.article-link {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  height: 100%;
  width: 100%;
  text-align: start;
  border-radius: var(--p-card-border-radius);
}
.article-caption {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  justify-content: space-between;
}
.article-caption svg {
  flex: none;
}
</style>
