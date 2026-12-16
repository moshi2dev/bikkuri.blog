<script setup lang="ts">
import { onMounted, ref, shallowRef } from "vue";
import { listArticles } from "../lib/articles";

const articles = shallowRef<Awaited<ReturnType<typeof listArticles>>>([]);
const loading = ref(false);
const failed = ref(false);
const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  dateStyle: "short",
  timeStyle: "short",
});

async function refresh() {
  if (loading.value) return;
  loading.value = true;
  failed.value = false;
  try {
    articles.value = await listArticles();
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}

onMounted(refresh);
</script>

<template>
  <section aria-labelledby="article-list-title">
    <header>
      <h2 id="article-list-title">記事一覧</h2>
      <button type="button" :disabled="loading" @click="refresh">更新</button>
    </header>
    <p v-if="loading" role="status">記事を取得中…</p>
    <p v-else-if="failed" role="alert">
      記事を取得できませんでした。ローカルリレーの起動を確認して「更新」を押してください。
    </p>
    <p v-else-if="!articles.length" role="status">記事はまだありません。</p>
    <ol v-if="articles.length">
      <li v-for="article in articles" :key="article.id">
        <strong>{{ article.title }}</strong>
        <small>
          <time :datetime="article.updatedAt.toISOString()">
            {{ dateFormat.format(article.updatedAt) }}
          </time>
          ·
          <span :title="article.pubkey">
            {{ article.pubkey.slice(0, 6) }}…{{ article.pubkey.slice(-4) }}
          </span>
        </small>
      </li>
    </ol>
  </section>
</template>

<style scoped>
section {
  max-width: 40rem;
  margin-block: 1.5rem;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
h2 {
  margin: 0;
  font-size: 1.25rem;
}
ol {
  list-style: none;
  padding: 0;
  margin-block: 0.5rem;
}
li {
  border-top: 1px solid #8885;
  padding-block: 0.65rem;
  overflow-wrap: anywhere;
}
small {
  display: block;
  margin-top: 0.25rem;
  color: #555;
}
</style>
