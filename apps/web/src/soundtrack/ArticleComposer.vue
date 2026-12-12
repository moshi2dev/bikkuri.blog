<script setup lang="ts">
import { ArrowUp } from "@lucide/vue";
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { loadChatGptModels, type ChatGptModel } from "../auth/chatgpt-models";
import { articleEndpoint, type Article } from "./article";
import { readArticleEvents } from "./article-events";
import ArticleDocument from "./ArticleDocument.vue";
import ArticlePlayer from "./ArticlePlayer.vue";
import ModelPicker from "./ModelPicker.vue";
import type { WebSource } from "./source";

const topic = ref("");
const models = ref<ChatGptModel[]>([]);
const model = ref("");
const loadingModels = ref(false);
const modelError = ref("");
const result = ref<Article>();
const sources = ref<WebSource[]>([]);
const pending = ref(false);
const selecting = ref(false);
const error = ref("");
const signIn = ref("");
const player = useTemplateRef("player");
let active: AbortController | undefined;
let initializedModel = false;

function cancel() {
  active?.abort();
  player.value?.stop();
}

onBeforeUnmount(cancel);

async function refreshModels() {
  loadingModels.value = true;
  modelError.value = "";
  try {
    models.value = await loadChatGptModels();
    if (!initializedModel && models.value.length) {
      model.value = models.value[0].slug;
      initializedModel = true;
    } else if (!models.value.some(({ slug }) => slug === model.value)) {
      model.value = "";
    }
    if (!models.value.length) modelError.value = "利用できるChatGPTモデルがありません。";
  } catch (cause) {
    modelError.value = cause instanceof Error ? cause.message : "モデルを取得できませんでした。";
  } finally {
    loadingModels.value = false;
  }
}

onMounted(refreshModels);

async function generate() {
  if (pending.value || !model.value || !topic.value.trim()) return;
  pending.value = true;
  selecting.value = false;
  result.value = undefined;
  sources.value = [];
  error.value = "";
  signIn.value = "";
  const id = crypto.randomUUID();
  const controller = new AbortController();
  active = controller;
  player.value?.prepare(id);
  try {
    const response = await fetch(articleEndpoint(id), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic: topic.value, model: model.value }),
      signal: controller.signal,
    });
    if (!response.ok) {
      const data: unknown = await response.json();
      const code = typeof data === "object" && data !== null && "error" in data ? data.error : null;
      if (response.status === 401) {
        signIn.value = code === "osu_required" ? "osu!にログイン" : "ChatGPTにログイン";
        return;
      }
      if (code === "invalid_model") {
        error.value = "選んだモデルを利用できません。モデル一覧を更新してください。";
        return;
      }
      throw new Error("記事を生成できませんでした。");
    }
    await readArticleEvents(
      response,
      (article) => {
        result.value = article;
      },
      (references) => {
        sources.value = references;
      },
    );
    selecting.value = true;
    await nextTick();
    if (!controller.signal.aborted) await player.value?.select(controller.signal);
  } catch (cause) {
    if (!controller.signal.aborted) {
      error.value = cause instanceof Error ? cause.message : "記事を生成できませんでした。";
    }
  } finally {
    if (!selecting.value || controller.signal.aborted) player.value?.stop();
    if (controller.signal.aborted) {
      selecting.value = false;
      error.value = "生成を中止しました。表示済みの記事はそのままです。";
    }
    active = undefined;
    pending.value = false;
  }
}
</script>

<template>
  <div>
    <h1>記事を生成</h1>
    <form class="composer" @submit.prevent="generate">
      <textarea
        id="topic"
        v-model="topic"
        aria-label="テーマ"
        placeholder="記事のテーマを入力"
        :disabled="pending"
        required
      />
      <div class="controls actions">
        <ModelPicker
          v-model="model"
          :models="models"
          :loading="loadingModels"
          :disabled="pending"
          @refresh="refreshModels"
        />
        <span v-if="pending" role="status">{{
          selecting ? "選曲中…" : sources.length ? "生成中…" : "Web調査中…"
        }}</span>
        <button v-if="pending" class="composer-action" type="button" @click="cancel">
          生成中止
        </button>
        <button
          v-else
          class="primary composer-action"
          type="submit"
          aria-label="記事を生成"
          :disabled="!model || !topic.trim()"
        >
          <ArrowUp :size="20" :stroke-width="2" />
        </button>
      </div>
    </form>
    <p v-if="modelError" role="alert">{{ modelError }}</p>
    <p v-if="signIn" role="alert">{{ signIn }}してください。</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <ArticleDocument v-if="result" :article="result" :sources="sources" />
    <ArticlePlayer v-show="selecting" ref="player" />
  </div>
</template>

<style scoped>
.composer {
  display: grid;
  gap: 0.5rem;
  padding: clamp(0.65rem, 2vw, 0.9rem);
  border: 1px solid #e9e5eb;
  border-radius: var(--radius-surface);
  background: var(--surface);
  box-shadow: var(--elevation);
}

h1 {
  margin: 0 0 1.35rem;
  font-size: clamp(1.45rem, 4vw, 1.95rem);
  line-height: 1.3;
}

.composer > textarea {
  width: 100%;
  min-height: 4.35rem;
  max-height: 16rem;
  resize: none;
  field-sizing: content;
  border: 0;
  background: transparent;
}

.actions {
  justify-content: end;
}

.actions [role="status"] {
  font-size: 0.875rem;
}

.composer-action {
  border-radius: 999px;
}

.composer-action.primary {
  display: grid;
  place-items: center;
  width: 2.75rem;
  padding: 0;
  font-size: 1.25rem;
  line-height: 1;
}
</style>
