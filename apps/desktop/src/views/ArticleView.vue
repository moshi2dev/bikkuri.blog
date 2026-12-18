<script setup lang="ts">
import { onMounted, ref, shallowRef } from "vue";
import AccountMenu from "../components/AccountMenu.vue";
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
  <main>
    <nav aria-label="ナビゲーション">
      <RouterLink to="/#article-list-title">← 記事一覧に戻る</RouterLink>
      <AccountMenu :running="runningPrompt" />
    </nav>
    <p v-if="state === 'loading'" role="status">記事を取得中…</p>
    <p v-else-if="state === 'missing'" role="status">記事が見つかりませんでした。</p>
    <div v-else-if="state === 'failed'">
      <p role="alert">記事を取得できませんでした。</p>
      <button type="button" @click="load">再試行</button>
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
