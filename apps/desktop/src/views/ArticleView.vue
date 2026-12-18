<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import Button from "primevue/button";
import AppLayout from "../components/AppLayout.vue";
import ArticleCanvas from "../components/ArticleCanvas.vue";
import ArticleHeader from "../components/ArticleHeader.vue";
import { articleQuery } from "../lib/articleQueries";
import { relayUrl } from "../lib/relaySettings";

const props = defineProps<{ address: string }>();
const {
  data: article,
  isFetching,
  isError,
  refetch,
} = useQuery(() => articleQuery(relayUrl.value, props.address));
</script>

<template>
  <AppLayout>
    <template #system><ArticleHeader :article="article ?? undefined" /></template>
    <div v-if="isFetching || isError || !article" class="article-status">
      <p v-if="isFetching" role="status">記事を取得中…</p>
      <template v-else-if="isError">
        <p role="alert">記事を取得できませんでした。</p>
        <Button type="button" severity="secondary" label="再試行" @click="refetch()" />
      </template>
      <p v-else role="status">記事が見つかりませんでした。</p>
    </div>
    <ArticleCanvas v-else :key="article.id" :id="article.id" :prompt="article.content" />
  </AppLayout>
</template>

<style scoped>
.article-status {
  display: grid;
  align-content: center;
  justify-items: center;
  height: 100%;
}
</style>
