<script setup lang="ts">
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import ArticleForm from "./ArticleForm.vue";
import ArticleMeta from "./ArticleMeta.vue";
import { computed, onMounted, ref, shallowRef } from "vue";
import { listArticles, type Article } from "../lib/articles";
import { connectRelay } from "../lib/nostr";
import { relayUrl } from "../lib/relaySettings";

const relayUrlInput = ref(relayUrl.value);
const changed = computed(() => relayUrlInput.value.trim() !== relayUrl.value);
const publishing = ref(false);
const articles = shallowRef<Article[]>([]);
const connecting = ref(false);
const connectionFailed = ref(false);
const listState = ref<"idle" | "loading" | "ready" | "failed">("idle");
const busy = computed(() => connecting.value || listState.value === "loading");

async function updateRelay() {
  if (busy.value || publishing.value) return;
  connecting.value = true;
  connectionFailed.value = false;
  try {
    const relay = await connectRelay(relayUrlInput.value.trim());
    if (relay.url !== relayUrl.value) {
      articles.value = [];
      listState.value = "idle";
    }
    relayUrl.value = relay.url;
    relayUrlInput.value = relay.url;
  } catch {
    connectionFailed.value = true;
  } finally {
    connecting.value = false;
  }
}

async function refresh() {
  if (busy.value) return;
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
    <form class="relay-form" @submit.prevent="updateRelay">
      <label for="relay-url">リレー URL</label>
      <InputText
        id="relay-url"
        v-model="relayUrlInput"
        type="url"
        required
        :disabled="connecting || publishing"
        @input="connectionFailed = false"
      />
      <Button
        type="submit"
        severity="secondary"
        :label="connecting ? '接続中…' : '接続先を更新'"
        :disabled="busy || publishing"
      />
    </form>
    <p v-if="connectionFailed" role="alert">
      接続できませんでした。リレー URL（ws:// または wss://）と接続状態を確認してください。
    </p>
    <small v-if="changed">現在の接続先は {{ relayUrl }} です。</small>
    <ArticleForm
      v-model:pending="publishing"
      :relay-url="changed || connecting ? null : relayUrl"
    />
    <div class="list-heading">
      <h2 id="article-list-title">記事一覧</h2>
      <Button
        type="button"
        severity="secondary"
        label="一覧を更新"
        :disabled="busy"
        @click="refresh"
      />
    </div>
    <p v-if="listState === 'idle'" role="status">「一覧を更新」で記事を取得できます。</p>
    <p v-else-if="listState === 'loading'" role="status">記事を取得中…</p>
    <p v-else-if="listState === 'failed'" role="alert">記事を取得できませんでした。</p>
    <p v-else-if="!articles.length" role="status">記事はまだありません。</p>
    <ol v-if="articles.length">
      <li v-for="article in articles" :key="article.id">
        <strong>
          <RouterLink :to="{ name: 'article', params: { address: article.address } }">
            {{ article.title }}
          </RouterLink>
        </strong>
        <ArticleMeta :article="article" />
      </li>
    </ol>
  </section>
</template>

<style scoped>
section {
  max-width: 40rem;
  margin-block: 1.5rem;
}
.relay-form,
.list-heading {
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
