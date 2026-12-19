<script setup lang="ts">
import { ChevronRight } from "@lucide/vue";
import { useQuery } from "@tanstack/vue-query";
import Button from "primevue/button";
import { onMounted } from "vue";
import AppLink from "./AppLink.vue";
import ArticleCover from "./ArticleCover.vue";
import ArticleMeta from "./ArticleMeta.vue";
import OpenInApp from "./OpenInApp.vue";
import { articleListQuery } from "../lib/articleQueries";
import { relayUrl } from "../lib/relaySettings";

const { state: list, refetch } = useQuery(() => articleListQuery(relayUrl.value));

onMounted(refetch);
</script>

<template>
  <section aria-label="記事">
    <div class="list-heading">
      <h1 id="article-list-title">記事一覧</h1>
      <Button
        type="button"
        severity="secondary"
        label="一覧を更新"
        :disabled="list.isFetching"
        @click="refetch()"
      />
    </div>
    <p v-if="list.isFetching" role="status">記事を取得中…</p>
    <p v-else-if="list.isPending" role="status">「一覧を更新」で記事を取得できます。</p>
    <p v-else-if="list.isError" role="alert">記事を取得できませんでした。</p>
    <p v-else-if="!list.data?.length" role="status">記事はまだありません。</p>
    <ol v-if="list.data?.length">
      <li v-for="article in list.data" :key="article.id">
        <AppLink
          :to="{ name: 'article', params: { address: article.address } }"
          :aria-label="article.title"
          class="article-link"
          severity="secondary"
          text
        >
          <ArticleCover :image-url="article.imageUrl" />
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
  width: 100%;
  text-align: start;
  border-radius: var(--p-card-border-radius);
}
.article-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: space-between;
  margin-inline: var(--p-button-padding-x);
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
