<script setup lang="ts">
import { RefreshCw, Share2 } from "@lucide/vue";
import { useQuery } from "@tanstack/vue-query";
import Button from "primevue/button";
import { computed, ref, useTemplateRef } from "vue";
import AppLayout from "../components/AppLayout.vue";
import ArticleCanvas from "../components/ArticleCanvas.vue";
import ArticleHeader from "../components/ArticleHeader.vue";
import DeleteArticleDialog from "../components/DeleteArticleDialog.vue";
import IconButton from "../components/IconButton.vue";
import OpenInApp from "../components/OpenInApp.vue";
import TipRecipientDialog from "../components/TipRecipientDialog.vue";
import { articleQuery } from "../lib/articleQueries";
import { relayUrl } from "../lib/relaySettings";
import { session } from "../lib/session";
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
const sourceVisible = ref(false);
const canvas = useTemplateRef<InstanceType<typeof ArticleCanvas>>("canvas");

function regenerate() {
  sourceVisible.value = false;
  void canvas.value?.regenerateFromPrompt();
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
        <TipRecipientDialog v-if="article" :article="article" :relay-url="sourceRelay" />
        <DeleteArticleDialog v-if="article" :article="article" :relay-url="sourceRelay" />
        <IconButton
          v-if="article"
          :icon="RefreshCw"
          :label="canvas?.generating ? '記事を再生成中' : '記事を再生成'"
          :class="{ 'reloading-article': canvas?.generating }"
          :aria-busy="canvas?.generating"
          :disabled="!canvas || canvas.generating || !session.canRunPrompts"
          @click="regenerate"
        />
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
          ref="canvas"
          :key="article.id"
          :id="article.id"
          :prompt="article.content"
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
@media (prefers-reduced-motion: no-preference) {
  .reloading-article :deep(svg) {
    animation: article-reload 0.8s linear infinite;
  }
}
@keyframes article-reload {
  to {
    transform: rotate(360deg);
  }
}
</style>
