<script setup lang="ts">
import { Share2, Trash2 } from "@lucide/vue";
import { useQuery } from "@tanstack/vue-query";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import { computed, ref } from "vue";
import AppLayout from "../components/AppLayout.vue";
import ArticleCanvas from "../components/ArticleCanvas.vue";
import ArticleHeader from "../components/ArticleHeader.vue";
import IconButton from "../components/IconButton.vue";
import OpenInApp from "../components/OpenInApp.vue";
import { articleQuery } from "../lib/articleQueries";
import { clearArticleConversation } from "../lib/articleConversationCache";
import { clearArticleGeneration } from "../lib/articleGeneration";
import { relayUrl } from "../lib/relaySettings";
import { useCopyArticleLink } from "../lib/useCopyArticleLink";

const props = defineProps<{ address: string; relay?: string }>();
const sourceRelay = computed(() => props.relay ?? relayUrl.value);
const copy = useCopyArticleLink();
const {
  data: article,
  isFetching,
  isError,
  refetch,
} = useQuery(() => articleQuery(sourceRelay.value, props.address));
const deletingId = ref<string>();
const sourceVisible = ref(false);
const deleted = ref(new Map<string, number>());
const confirmDelete = computed({
  get: () => deletingId.value !== undefined,
  set: (visible) => {
    if (!visible) deletingId.value = undefined;
  },
});

function deleteCache() {
  const id = deletingId.value;
  if (!id) return;
  clearArticleGeneration(id);
  clearArticleConversation(id);
  deleted.value.set(id, (deleted.value.get(id) ?? 0) + 1);
  deletingId.value = undefined;
}
</script>

<template>
  <AppLayout>
    <template #system>
      <ArticleHeader
        :article="article ?? undefined"
        :source-visible="sourceVisible"
        @toggle-source="sourceVisible = !sourceVisible"
      >
        <OpenInApp class="compact" :address="address" :relay="sourceRelay" />
        <IconButton
          v-if="article"
          :icon="Share2"
          label="共有リンクをコピー"
          @click="copy(article.address, sourceRelay)"
        />
        <Button
          v-if="article"
          type="button"
          text
          rounded
          severity="danger"
          aria-label="生成キャッシュを削除"
          @click="deletingId = article.id"
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </ArticleHeader>
    </template>
    <div v-if="isFetching || isError || !article" class="article-status">
      <p v-if="isFetching" role="status">記事を取得中…</p>
      <template v-else-if="isError">
        <p role="alert">記事を取得できませんでした。</p>
        <Button type="button" severity="secondary" label="再試行" @click="refetch()" />
      </template>
      <p v-else role="status">記事が見つかりませんでした。</p>
    </div>
    <div v-else class="article-faces">
      <Transition name="article-flip">
        <ArticleCanvas
          v-show="!sourceVisible"
          :key="JSON.stringify([article.id, deleted.get(article.id)])"
          :id="article.id"
          :prompt="article.content"
          :auto-generate="!deleted.has(article.id)"
          :inert="sourceVisible"
        />
      </Transition>
      <Transition name="article-flip">
        <section
          v-show="sourceVisible"
          class="article-source"
          aria-label="元のプロンプト"
          :inert="!sourceVisible"
          tabindex="0"
        >
          <pre>{{ article.content }}</pre>
        </section>
      </Transition>
    </div>
    <Dialog v-model:visible="confirmDelete" modal header="生成キャッシュを削除">
      <p>この端末の生成結果と対話を削除します。公開記事は削除されません。</p>
      <template #footer>
        <Button
          type="button"
          label="キャンセル"
          severity="secondary"
          @click="confirmDelete = false"
        />
        <Button type="button" label="削除" severity="danger" @click="deleteCache" />
      </template>
    </Dialog>
  </AppLayout>
</template>

<style scoped>
.article-status {
  display: grid;
  align-content: center;
  justify-items: center;
  height: 100%;
}
.article-faces {
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  height: 100%;
}
.article-faces > * {
  grid-area: 1 / 1;
  min-height: 0;
}
.article-source {
  overflow: auto;
  background: var(--p-surface-0);
}
.article-source pre {
  max-width: 46rem;
  margin: 0 auto;
  padding: clamp(1rem, 5vw, 3rem);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font: inherit;
}
@media (prefers-reduced-motion: no-preference) {
  .article-flip-enter-active {
    animation: article-flip-in 200ms ease-out 180ms both;
  }
  .article-flip-leave-active {
    animation: article-flip-out 180ms ease-in both;
  }
  @keyframes article-flip-in {
    from {
      opacity: 0;
      transform: perspective(1200px) rotateY(-90deg);
    }
  }
  @keyframes article-flip-out {
    to {
      opacity: 0;
      transform: perspective(1200px) rotateY(90deg);
    }
  }
}
</style>
