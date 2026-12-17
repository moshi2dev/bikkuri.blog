<script setup lang="ts">
import { normalizeURL } from "nostr-tools/utils";
import ArticleForm from "./ArticleForm.vue";
import { computed, onMounted, ref, shallowRef } from "vue";
import { listArticles } from "../lib/articles";
import { relayUrl } from "../lib/relaySettings";

const relayUrlInput = ref(relayUrl.value);
const changed = computed(() => relayUrlInput.value.trim() !== relayUrl.value);
const publishing = ref(false);
const articles = shallowRef<Awaited<ReturnType<typeof listArticles>>>([]);
const loading = ref(false);
const failed = ref(false);
const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  dateStyle: "short",
  timeStyle: "short",
});

async function refresh() {
  if (loading.value || publishing.value) return;
  const url = relayUrlInput.value.trim();
  if (changed.value) articles.value = [];
  loading.value = true;
  failed.value = false;
  try {
    articles.value = await listArticles(url);
    // 一覧取得時に nostr-tools が正規化した接続先に投稿する。
    relayUrl.value = normalizeURL(url);
    relayUrlInput.value = relayUrl.value;
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}

onMounted(refresh);
</script>

<template>
  <section aria-label="記事">
    <form class="relay-form" @submit.prevent="refresh">
      <label for="relay-url">リレー URL</label>
      <input
        id="relay-url"
        v-model="relayUrlInput"
        type="url"
        required
        :disabled="loading || publishing"
      />
      <button type="submit" :disabled="loading || publishing">更新</button>
    </form>
    <small v-if="changed">「更新」で記事一覧を取得すると、投稿先も切り替わります。</small>
    <p v-if="loading" role="status">記事を取得中…</p>
    <p v-else-if="failed" role="alert">
      記事を取得できませんでした。リレー URL（ws:// または wss://）と接続状態を確認してください。
    </p>
    <ArticleForm v-model:pending="publishing" :relay-url="changed || loading ? null : relayUrl" />
    <h2 id="article-list-title">記事一覧</h2>
    <p v-if="!loading && !failed && !articles.length" role="status">記事はまだありません。</p>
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
.relay-form {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-block: 0.75rem;
}
input {
  flex: 1;
  min-width: 0;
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
  overflow-wrap: anywhere;
  margin-top: 0.25rem;
  color: #555;
}
</style>
