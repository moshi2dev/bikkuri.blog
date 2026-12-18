<script setup lang="ts">
import { ArrowLeft } from "@lucide/vue";
import Button from "primevue/button";
import { onMounted, ref, shallowRef } from "vue";
import AccountMenu from "../components/AccountMenu.vue";
import AppLayout from "../components/AppLayout.vue";
import AppLink from "../components/AppLink.vue";
import ArticleChat from "../components/ArticleChat.vue";
import ArticleCover from "../components/ArticleCover.vue";
import ArticleMeta from "../components/ArticleMeta.vue";
import { getArticle, type Article } from "../lib/articles";
import { relayUrl } from "../lib/relaySettings";

const props = defineProps<{ address: string }>();
const article = shallowRef<Article>();
const running = ref(false);
const generated = ref(false);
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
  <AppLayout :immersive="generated">
    <template #actions><AccountMenu :running="running" /></template>
    <AppLink v-if="!generated" to="/#article-list-title" severity="secondary" text>
      <ArrowLeft :size="16" />記事一覧に戻る
    </AppLink>
    <p v-if="state === 'loading'" role="status">記事を取得中…</p>
    <p v-else-if="state === 'missing'" role="status">記事が見つかりませんでした。</p>
    <div v-else-if="state === 'failed'">
      <p role="alert">記事を取得できませんでした。</p>
      <Button type="button" severity="secondary" label="再試行" @click="load" />
    </div>
    <article v-else-if="article">
      <header v-if="!generated">
        <h1>{{ article.title }}</h1>
        <ArticleMeta :article="article" />
      </header>
      <ArticleCover
        v-if="!generated && article.imageUrl"
        class="article-cover"
        :image-url="article.imageUrl"
      />
      <ArticleChat
        :prompt="article.content"
        v-model:running="running"
        v-model:generated="generated"
      />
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
