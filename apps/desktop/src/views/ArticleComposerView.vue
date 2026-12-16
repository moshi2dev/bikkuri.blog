<script setup lang="ts">
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { onMounted, onUnmounted, ref } from "vue";
import { RouterLink } from "vue-router";
import ModelPicker from "../components/ModelPicker.vue";
import ArticlePlayer from "../components/soundtrack/ArticlePlayer.vue";

type Model = { slug: string; displayName: string };
type Block = { kind: "heading" | "paragraph"; text: string } | { kind: "list"; items: string[] };
type Article = { title: string; blocks: Block[] };
type Source = { url: string; title: string };
type Track = { id: number; title: string; artist: string; cover: string | null };
type ArticleEvent =
  | { requestId: string; type: "sources"; sources: Source[] }
  | { requestId: string; type: "title"; title: string }
  | { requestId: string; type: "block"; block: Block }
  | { requestId: string; type: "complete" }
  | { requestId: string; type: "error"; code: string };

const topic = ref("");
const models = ref<Model[]>([]);
const model = ref("");
const article = ref<Article>();
const sources = ref<Source[]>([]);
const tracks = ref<Track[]>([]);
const loading = ref(false);
const generatingArticle = ref(false);
const loadingModels = ref(false);
const error = ref("");
const playbackId = ref("");
let unlisten: UnlistenFn | undefined;

async function refreshModels() {
  if (loadingModels.value) return;
  loadingModels.value = true;
  try {
    models.value = await invoke<Model[]>("list_models");
    if (!models.value.some((item) => item.slug === model.value))
      model.value = models.value[0]?.slug ?? "";
  } catch {
    error.value = "ChatGPT に接続してから記事を生成してください。";
  } finally {
    loadingModels.value = false;
  }
}

onMounted(refreshModels);
onUnmounted(() => unlisten?.());

async function cancelGeneration() {
  try {
    await invoke("cancel_article_generation", { requestId: playbackId.value });
  } catch {
    error.value = "記事生成を中止できませんでした。";
  }
}

async function generate() {
  if (loading.value || !topic.value.trim() || !model.value) return;
  loading.value = true;
  article.value = undefined;
  sources.value = [];
  tracks.value = [];
  error.value = "";
  const requestId = crypto.randomUUID();
  playbackId.value = requestId;
  const next: Article = { title: "", blocks: [] };
  let complete = false;
  try {
    unlisten = await listen<ArticleEvent>("article-event", ({ payload }) => {
      if (payload.requestId !== requestId) return;
      if (payload.type === "sources") sources.value = payload.sources;
      if (payload.type === "title") {
        next.title = payload.title;
        article.value = { title: next.title, blocks: [...next.blocks] };
      }
      if (payload.type === "block") {
        next.blocks.push(payload.block);
        article.value = { title: next.title, blocks: [...next.blocks] };
      }
      if (payload.type === "complete") {
        article.value = { title: next.title, blocks: [...next.blocks] };
        complete = true;
      }
      if (payload.type === "error")
        error.value = "記事を生成できませんでした。もう一度お試しください。";
    });
    generatingArticle.value = true;
    try {
      await invoke("generate_article", {
        requestId,
        model: model.value,
        topic: topic.value.trim(),
      });
    } finally {
      generatingArticle.value = false;
    }
    if (!complete || !next.title || !next.blocks.length)
      throw new Error("記事が完成しませんでした。");
    try {
      tracks.value = await invoke<Track[]>("select_playlist", {
        model: model.value,
        article: `${next.title}\n${next.blocks.map((block) => (block.kind === "list" ? block.items.join("\n") : block.text)).join("\n")}`,
      });
    } catch {
      // A generated article remains useful when osu! search is unavailable.
      error.value = "記事は生成しましたが、関連する楽曲を選曲できませんでした。";
    }
  } catch (cause) {
    if (cause === "ARTICLE_GENERATION_CANCELLED") {
      error.value = "記事生成を中止しました。受信済みの記事は残しています。";
    } else if (!article.value) {
      error.value = cause instanceof Error ? cause.message : "記事を生成できませんでした。";
    }
  } finally {
    generatingArticle.value = false;
    unlisten?.();
    unlisten = undefined;
    loading.value = false;
  }
}
</script>

<template>
  <main class="page">
    <RouterLink to="/">チャットへ戻る</RouterLink>
    <h1>記事を生成</h1>
    <form class="composer" @submit.prevent="generate">
      <label for="topic">記事のテーマ</label>
      <textarea
        id="topic"
        v-model="topic"
        required
        :disabled="loading"
        maxlength="500"
        placeholder="記事のテーマを入力"
      />
      <div class="controls">
        <ModelPicker
          v-model="model"
          :models="models"
          :loading="loadingModels"
          :disabled="loading"
          @refresh="refreshModels"
        />
        <button v-if="generatingArticle" class="secondary" type="button" @click="cancelGeneration">
          生成を中止
        </button>
        <button v-else class="primary" type="submit" :disabled="loading || !model || !topic.trim()">
          {{ loading ? "選曲中…" : "記事を生成" }}
        </button>
      </div>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <article v-if="article" class="document">
      <h2>{{ article.title }}</h2>
      <template v-for="(block, index) in article.blocks" :key="index">
        <h3 v-if="block.kind === 'heading'">{{ block.text }}</h3>
        <p v-else-if="block.kind === 'paragraph'">{{ block.text }}</p>
        <ul v-else>
          <li v-for="item in block.items" :key="item">{{ item }}</li>
        </ul>
      </template>
      <footer v-if="sources.length">
        <h3>出典</h3>
        <ol>
          <li v-for="source in sources" :key="source.url">
            <a :href="source.url" target="_blank" rel="noopener noreferrer">{{
              source.title || source.url
            }}</a>
          </li>
        </ol>
      </footer>
      <section v-if="tracks.length" aria-label="関連記事に合わせた楽曲">
        <h3>関連する楽曲</h3>
        <ol>
          <li v-for="track in tracks" :key="track.id">
            <img v-if="track.cover" :src="track.cover" alt="" width="48" height="48" />
            {{ track.artist }} — {{ track.title }}
          </li>
        </ol>
      </section>
    </article>
    <ArticlePlayer v-if="tracks.length" :request-id="playbackId" :tracks="tracks" />
  </main>
</template>

<style scoped>
h1 {
  margin-block: 1.25rem;
  font-size: clamp(1.45rem, 4vw, 1.95rem);
}
.composer {
  display: grid;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid var(--line);
  border-radius: var(--radius-surface);
  background: var(--surface);
  box-shadow: var(--elevation);
}
.controls {
  justify-content: end;
}
.document {
  margin-block: 2rem;
  line-height: 1.85;
}
.document h2 {
  font-size: clamp(1.65rem, 5vw, 2.45rem);
  line-height: 1.35;
}
.document footer {
  margin-top: 2rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--line);
}
img {
  vertical-align: middle;
  border-radius: 0.35rem;
}
</style>
