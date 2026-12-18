<script setup lang="ts">
import Button from "primevue/button";
import { onMounted, ref, shallowRef } from "vue";
import AccountMenu from "../components/AccountMenu.vue";
import AppLayout from "../components/AppLayout.vue";
import ArticleChat from "../components/ArticleChat.vue";
import ArticleMeta from "../components/ArticleMeta.vue";
import BikkuriBangButton from "../components/BikkuriBangButton.vue";
import { getArticle, type Article } from "../lib/articles";
import { relayUrl } from "../lib/relaySettings";
import { runningPrompt } from "../lib/session";

const props = defineProps<{ address: string }>();
const article = shallowRef<Article>();
const state = ref<"loading" | "ready" | "missing" | "failed">("loading");

async function load() {
  state.value = "loading";
  try {
    article.value = await getArticle(relayUrl.value, props.address);
    state.value = article.value ? "ready" : "missing";
  } catch {
    state.value = "failed";
  }
}

onMounted(load);
</script>

<template>
  <AppLayout>
    <template #actions><AccountMenu :running="runningPrompt" /></template>
    <RouterLink to="/#article-list-title">← 記事一覧に戻る</RouterLink>
    <p v-if="state === 'loading'" role="status">記事を取得中…</p>
    <p v-else-if="state === 'missing'" role="status">記事が見つかりませんでした。</p>
    <div v-else-if="state === 'failed'">
      <p role="alert">記事を取得できませんでした。</p>
      <Button type="button" severity="secondary" label="再試行" @click="load" />
    </div>
    <article v-else-if="article">
      <header>
        <h1>{{ article.title }}</h1>
        <ArticleMeta :article="article" />
      </header>
      <p class="content">{{ article.content }}</p>
      <footer>
        <BikkuriBangButton :article-id="article.id" />
      </footer>
    </article>
    <ArticleChat v-if="state === 'ready'" />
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
.content {
  white-space: pre-wrap;
  line-height: 1.8;
}
</style>
