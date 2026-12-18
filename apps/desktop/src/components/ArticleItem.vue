<script setup lang="ts">
import { ref, shallowRef } from "vue";
import { getArticle, type Article } from "../lib/articles";

const props = defineProps<{ article: Article; relayUrl: string }>();
const current = shallowRef(props.article);
const state = ref<"closed" | "loading" | "ready" | "missing" | "failed">("closed");
let requestId = 0;
const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  dateStyle: "short",
  timeStyle: "short",
});

async function toggle(event: Event) {
  // 閉じてから再度開いた場合、前の取得結果で上書きしない。
  const id = ++requestId;
  if (!(event.currentTarget as HTMLDetailsElement).open) {
    state.value = "closed";
    return;
  }
  state.value = "loading";
  try {
    const article = await getArticle(props.relayUrl, props.article);
    if (id !== requestId) return;
    if (article) current.value = article;
    state.value = article ? "ready" : "missing";
  } catch {
    if (id === requestId) state.value = "failed";
  }
}
</script>

<template>
  <details @toggle="toggle">
    <summary>
      <strong>{{ current.title }}</strong>
      <small>
        <time :datetime="current.updatedAt.toISOString()">
          {{ dateFormat.format(current.updatedAt) }}
        </time>
        ·
        <span :title="current.pubkey">
          {{ current.pubkey.slice(0, 6) }}…{{ current.pubkey.slice(-4) }}
        </span>
      </small>
    </summary>
    <p v-if="state === 'loading'" role="status">本文を取得中…</p>
    <p v-else-if="state === 'missing'" role="status">記事が見つかりませんでした。</p>
    <p v-else-if="state === 'failed'" role="alert">本文を取得できませんでした。</p>
    <p v-else-if="state === 'ready'" class="content">{{ current.content }}</p>
  </details>
</template>

<style scoped>
summary {
  cursor: pointer;
}
small {
  display: block;
  margin-top: 0.25rem;
  color: #555;
}
.content {
  white-space: pre-wrap;
}
</style>
