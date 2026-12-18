<script setup lang="ts">
import { useIsMutating, useMutation, useQuery } from "@tanstack/vue-query";
import { computed, onMounted, ref } from "vue";
import ArticleForm from "./ArticleForm.vue";
import ArticleMeta from "./ArticleMeta.vue";
import {
  articleListQuery,
  connectRelayMutation,
  publishArticleMutation,
} from "../lib/articleQueries";
import { relayUrl } from "../lib/relaySettings";

const relayUrlInput = ref(relayUrl.value);
const changed = computed(() => relayUrlInput.value.trim() !== relayUrl.value);
const { state: list, refetch } = useQuery(() => articleListQuery(relayUrl.value));
const {
  mutate: connect,
  isPending: connecting,
  isError: connectionFailed,
  reset,
} = useMutation(connectRelayMutation);
const pendingPosts = useIsMutating({ mutationKey: publishArticleMutation.mutationKey });
const publishing = computed(() => pendingPosts.value > 0);
const busy = computed(() => connecting.value || list.isFetching);

function updateRelay() {
  if (busy.value || publishing.value) return;
  connect(relayUrlInput.value, {
    onSuccess(url) {
      relayUrl.value = url;
      relayUrlInput.value = url;
    },
  });
}

onMounted(refetch);
</script>

<template>
  <section aria-label="記事">
    <form class="relay-form" @submit.prevent="updateRelay">
      <label for="relay-url">リレー URL</label>
      <input
        id="relay-url"
        v-model="relayUrlInput"
        type="url"
        required
        :disabled="connecting || publishing"
        @input="reset()"
      />
      <button type="submit" :disabled="busy || publishing">
        {{ connecting ? "接続中…" : "接続先を更新" }}
      </button>
    </form>
    <p v-if="connectionFailed" role="alert">
      接続できませんでした。リレー URL（ws:// または wss://）と接続状態を確認してください。
    </p>
    <small v-if="changed">現在の接続先は {{ relayUrl }} です。</small>
    <ArticleForm :relay-url="changed || connecting ? null : relayUrl" />
    <div class="list-heading">
      <h2 id="article-list-title">記事一覧</h2>
      <button type="button" :disabled="busy" @click="refetch()">一覧を更新</button>
    </div>
    <p v-if="list.isFetching" role="status">記事を取得中…</p>
    <p v-else-if="list.isPending" role="status">「一覧を更新」で記事を取得できます。</p>
    <p v-else-if="list.isError" role="alert">記事を取得できませんでした。</p>
    <p v-else-if="!list.data.length" role="status">記事はまだありません。</p>
    <ol v-if="list.data?.length">
      <li v-for="article in list.data" :key="article.id">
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
