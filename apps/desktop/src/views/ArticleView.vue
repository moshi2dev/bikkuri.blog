<script setup lang="ts">
import { Share2 } from "@lucide/vue";
import Button from "primevue/button";
import { useToast } from "primevue/usetoast";
import { computed, onMounted, ref, shallowRef } from "vue";
import AppLayout from "../components/AppLayout.vue";
import ArticleCanvas from "../components/ArticleCanvas.vue";
import ArticleHeader from "../components/ArticleHeader.vue";
import IconButton from "../components/IconButton.vue";
import { createArticleLink } from "../lib/articleLinks";
import { getArticle, type Article } from "../lib/articles";
import { relayUrl } from "../lib/relaySettings";

const props = defineProps<{ address: string; relay?: string }>();
const article = shallowRef<Article>();
const sourceRelay = computed(() => props.relay ?? relayUrl.value);
const toast = useToast();
const state = ref<"loading" | "ready" | "missing" | "failed">("loading");

async function load() {
  state.value = "loading";
  try {
    article.value = await getArticle(sourceRelay.value, props.address);
    state.value = article.value ? "ready" : "missing";
  } catch {
    state.value = "failed";
  }
}

async function copyLink() {
  if (!article.value) return;
  try {
    await navigator.clipboard.writeText(
      createArticleLink(article.value.address, sourceRelay.value),
    );
    toast.add({ severity: "success", summary: "共有リンクをコピーしました", life: 3500 });
  } catch {
    toast.add({ severity: "error", summary: "共有リンクをコピーできませんでした", life: 5000 });
  }
}

onMounted(load);
</script>

<template>
  <AppLayout>
    <template #system>
      <ArticleHeader :article="article">
        <IconButton
          v-if="state === 'ready'"
          :icon="Share2"
          label="共有リンクをコピー"
          @click="copyLink"
        />
      </ArticleHeader>
    </template>
    <div v-if="state !== 'ready'" class="article-status">
      <p v-if="state === 'loading'" role="status">記事を取得中…</p>
      <p v-else-if="state === 'missing'" role="status">記事が見つかりませんでした。</p>
      <template v-else>
        <p role="alert">記事を取得できませんでした。</p>
        <Button type="button" severity="secondary" label="再試行" @click="load" />
      </template>
    </div>
    <ArticleCanvas
      v-else-if="article"
      :key="article.id"
      :id="article.id"
      :prompt="article.content"
    />
  </AppLayout>
</template>

<style scoped>
.article-status {
  display: grid;
  align-content: center;
  justify-items: center;
  height: 100%;
}
</style>
