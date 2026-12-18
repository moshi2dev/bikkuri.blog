<script setup lang="ts">
import { ArrowLeft } from "@lucide/vue";
import { useQuery } from "@tanstack/vue-query";
import Button from "primevue/button";
import AccountMenu from "../components/AccountMenu.vue";
import AppLayout from "../components/AppLayout.vue";
import AppLink from "../components/AppLink.vue";
import ArticleChat from "../components/ArticleChat.vue";
import ArticleCover from "../components/ArticleCover.vue";
import ArticleMeta from "../components/ArticleMeta.vue";
import BikkuriBangButton from "../components/BikkuriBangButton.vue";
import { useBikkuriBang } from "../composables/useBikkuriBang";
import { articleQuery } from "../lib/articleQueries";
import { relayUrl } from "../lib/relaySettings";
import { runningPrompt } from "../lib/session";

const props = defineProps<{ address: string }>();
const { chain, recipient } = useBikkuriBang();
const {
  data: article,
  isFetching,
  isError,
  refetch,
} = useQuery(() => articleQuery(relayUrl.value, props.address));
</script>

<template>
  <AppLayout>
    <template #actions><AccountMenu :running="runningPrompt" /></template>
    <AppLink to="/#article-list-title" severity="secondary" text>
      <ArrowLeft :size="16" />記事一覧に戻る
    </AppLink>
    <p v-if="isFetching" role="status">記事を取得中…</p>
    <div v-else-if="isError">
      <p role="alert">記事を取得できませんでした。</p>
      <Button type="button" severity="secondary" label="再試行" @click="refetch()" />
    </div>
    <p v-else-if="!article" role="status">記事が見つかりませんでした。</p>
    <article v-else>
      <header>
        <h1>{{ article.title }}</h1>
        <ArticleMeta :article="article" :tip-recipient="chain ? recipient : undefined" />
      </header>
      <ArticleCover v-if="article.imageUrl" class="article-cover" :image-url="article.imageUrl" />
      <footer>
        <BikkuriBangButton :article-id="article.id" />
      </footer>
      <ArticleChat :prompt="article.content" />
    </article>
  </AppLayout>
</template>

<style scoped>
header {
  margin-block: 2rem 1.5rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid #8885;
}
h1 {
  margin: 0;
  line-height: 1.4;
}
.article-cover {
  margin-block-end: 1.5rem;
}
</style>
