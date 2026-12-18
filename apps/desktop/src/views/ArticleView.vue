<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import AccountMenu from "../components/AccountMenu.vue";
import ArticleMeta from "../components/ArticleMeta.vue";
import BikkuriBangButton from "../components/BikkuriBangButton.vue";
import { articleQuery } from "../lib/articleQueries";
import { relayUrl } from "../lib/relaySettings";
import { runningPrompt } from "../lib/session";

const props = defineProps<{ address: string }>();
const {
  data: article,
  isFetching,
  isError,
  refetch,
} = useQuery(() => articleQuery(relayUrl.value, props.address));
</script>

<template>
  <main>
    <nav aria-label="ナビゲーション">
      <RouterLink to="/#article-list-title">← 記事一覧に戻る</RouterLink>
      <AccountMenu :running="runningPrompt" />
    </nav>
    <p v-if="isFetching" role="status">記事を取得中…</p>
    <div v-else-if="isError">
      <p role="alert">記事を取得できませんでした。</p>
      <button type="button" @click="refetch()">再試行</button>
    </div>
    <p v-else-if="!article" role="status">記事が見つかりませんでした。</p>
    <article v-else>
      <header>
        <h1>{{ article.title }}</h1>
        <ArticleMeta :article="article" />
      </header>
      <p class="content">{{ article.content }}</p>
      <footer>
        <BikkuriBangButton :article-id="article.id" />
      </footer>
    </article>
  </main>
</template>

<style scoped>
main {
  max-width: 40rem;
  margin: 2rem auto;
  padding-inline: 1rem;
  overflow-wrap: anywhere;
}
nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
header {
  margin-block: 2rem 1.5rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid #8885;
}
h1 {
  margin: 0;
  line-height: 1.4;
}
.content {
  white-space: pre-wrap;
  line-height: 1.8;
}
</style>
