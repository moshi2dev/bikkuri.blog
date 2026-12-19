<script setup lang="ts">
import { Share2 } from "@lucide/vue";
import { useQuery } from "@tanstack/vue-query";
import Button from "primevue/button";
import { computed } from "vue";
import AppLayout from "../components/AppLayout.vue";
import ArticleCanvas from "../components/ArticleCanvas.vue";
import ArticleHeader from "../components/ArticleHeader.vue";
import IconButton from "../components/IconButton.vue";
import OpenInApp from "../components/OpenInApp.vue";
import { articleQuery } from "../lib/articleQueries";
import { relayUrl } from "../lib/relaySettings";
import { useCopyArticleLink } from "../lib/useCopyArticleLink";

const props = defineProps<{ address: string; relay?: string }>();
const sourceRelay = computed(() => props.relay ?? relayUrl.value);
const copy = useCopyArticleLink();
const {
  data: article,
  isFetching,
  isError,
  refetch,
} = useQuery(() => articleQuery(sourceRelay.value, props.address));
</script>

<template>
  <AppLayout>
    <template #system>
      <ArticleHeader :article="article ?? undefined">
        <OpenInApp class="compact" :address="address" :relay="sourceRelay" />
        <IconButton
          v-if="article"
          :icon="Share2"
          label="共有リンクをコピー"
          @click="copy(article.address, sourceRelay)"
        />
      </ArticleHeader>
    </template>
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
