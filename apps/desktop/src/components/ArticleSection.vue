<script setup lang="ts">
import { ChevronRight, Settings2 } from "@lucide/vue";
import { useQuery } from "@tanstack/vue-query";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import { onMounted, ref, watch } from "vue";
import AppLink from "./AppLink.vue";
import ArticleCover from "./ArticleCover.vue";
import ArticleMeta from "./ArticleMeta.vue";
import ArticleModelSettings from "./ArticleModelSettings.vue";
import IconButton from "./IconButton.vue";
import OpenInApp from "./OpenInApp.vue";
import { articleListQuery } from "../lib/articleQueries";
import { articleModel } from "../lib/articleModel";
import { relayUrl } from "../lib/relaySettings";
import { session } from "../lib/session";
import { useArticleOgp } from "../lib/useArticleOgp";

const {
  data: articles,
  isFetching,
  isPending,
  isError,
  refetch,
} = useQuery(() => articleListQuery(relayUrl.value));
const { cardFor, pending } = useArticleOgp(() => articles.value);
const modelDialog = ref(false);
watch(
  () => session.value.canRunPrompts,
  (allowed) => {
    if (allowed && !articleModel.value) modelDialog.value = true;
  },
  { immediate: true },
);

onMounted(refetch);
</script>

<template>
  <section aria-label="記事">
    <div class="list-heading">
      <h1 id="article-list-title">記事一覧</h1>
      <div class="list-actions">
        <IconButton
          :icon="Settings2"
          label="記事生成モデルを変更"
          :disabled="!session.canRunPrompts"
          @click="modelDialog = true"
        />
        <Button
          type="button"
          severity="secondary"
          label="一覧を更新"
          :disabled="isFetching"
          @click="refetch()"
        />
      </div>
    </div>
    <Dialog v-model:visible="modelDialog" modal header="記事生成モデルを選ぶ">
      <ArticleModelSettings />
      <template #footer>
        <Button type="button" label="閉じる" @click="modelDialog = false" />
      </template>
    </Dialog>
    <p v-if="isFetching" role="status">記事を取得中…</p>
    <p v-else-if="isPending" role="status">「一覧を更新」で記事を取得できます。</p>
    <p v-else-if="isError" role="alert">記事を取得できませんでした。</p>
    <p v-else-if="!articles?.length" role="status">記事はまだありません。</p>
    <ol v-if="articles?.length">
      <li v-for="article in articles" :key="article.id">
        <AppLink
          :to="{ name: 'article', params: { address: article.address } }"
          :aria-label="article.title"
          class="article-link"
          severity="secondary"
          text
        >
          <ArticleCover
            :image-url="article.imageUrl"
            :ogp="cardFor(article.id)"
            :generating="pending.has(article.id)"
          />
          <span class="article-caption">
            <strong>{{ article.title }}</strong>
            <ChevronRight :size="18" aria-hidden="true" />
          </span>
        </AppLink>
        <div class="article-meta">
          <ArticleMeta :article="article" />
          <OpenInApp :address="article.address" :relay="relayUrl" />
        </div>
      </li>
    </ol>
  </section>
</template>

<style scoped>
section {
  max-width: 40rem;
  margin-inline: auto;
  margin-block: 1.5rem;
}
.list-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-block: 0.75rem;
}
h1 {
  margin: 0;
  font-size: 1.25rem;
}
.list-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
ol {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: 0.75rem;
  list-style: none;
  padding: 0;
  margin-block: 0.5rem;
}
.article-link {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  width: 100%;
  text-align: start;
  border-radius: var(--p-card-border-radius);
}
.article-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin-inline: var(--p-button-padding-x);
}
.article-caption {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  justify-content: space-between;
  line-height: 1.4;
  min-block-size: 2lh;
}
.article-caption strong {
  display: -webkit-box;
  min-width: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.article-caption svg {
  flex: none;
}
</style>
