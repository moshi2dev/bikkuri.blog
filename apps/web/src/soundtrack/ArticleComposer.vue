<script setup lang="ts">
import { nextTick, onMounted, ref, useTemplateRef } from "vue";
import { loadChatGptModels, type ChatGptModel } from "../auth/chatgpt-models";
import { articleEndpoint, isArticle, type Article } from "./article";
import ArticlePlayer from "./ArticlePlayer.vue";

const topic = ref("");
const models = ref<ChatGptModel[]>([]);
const model = ref("");
const loadingModels = ref(false);
const modelError = ref("");
const result = ref<Article>();
const pending = ref(false);
const error = ref("");
const signIn = ref("");
const player = useTemplateRef("player");

async function refreshModels() {
  loadingModels.value = true;
  modelError.value = "";
  try {
    models.value = await loadChatGptModels();
    if (!models.value.some(({ slug }) => slug === model.value)) model.value = "";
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
  result.value = undefined;
  error.value = "";
  signIn.value = "";
  const id = crypto.randomUUID();
  player.value?.prepare(id);
  try {
    const response = await fetch(articleEndpoint(id), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic: topic.value, model: model.value }),
    });
    const data: unknown = await response.json();
    const code = typeof data === "object" && data !== null && "error" in data ? data.error : null;
    if (response.status === 401) {
      signIn.value = code === "osu_required" ? "osu!にログイン" : "ChatGPTにログイン";
      return;
    }
    if (code === "invalid_article") {
      error.value = "ChatGPTの返答が記事データの形式ではありませんでした。";
      return;
    }
    if (code === "invalid_model") {
      error.value = "選んだモデルを利用できません。モデル一覧を更新してください。";
      return;
    }
    if (
      !response.ok ||
      typeof data !== "object" ||
      data === null ||
      !("article" in data) ||
      !isArticle(data.article)
    )
      throw new Error();
    result.value = data.article;
    await nextTick();
    await player.value?.select();
  } catch {
    error.value = "記事を生成できませんでした。";
  } finally {
    if (!result.value) player.value?.stop();
    pending.value = false;
  }
}
</script>

<template>
  <div class="composer">
    <form class="panel controls" @submit.prevent="generate">
      <label for="article-model">モデル</label>
      <select id="article-model" v-model="model" :disabled="pending || loadingModels" required>
        <option value="" disabled>{{ loadingModels ? "取得中…" : "モデルを選択" }}</option>
        <option v-for="option in models" :key="option.slug" :value="option.slug">
          {{ option.displayName }}
        </option>
      </select>
      <button type="button" :disabled="pending || loadingModels" @click="refreshModels">
        モデル更新
      </button>
      <label for="topic">テーマ</label>
      <input id="topic" v-model="topic" required />
      <button class="primary" type="submit" :disabled="pending || !model || !topic.trim()">
        {{ pending ? (result ? "選曲中…" : "生成中…") : "ChatGPTで生成" }}
      </button>
    </form>
    <p v-if="modelError" role="alert">{{ modelError }}</p>
    <p v-if="signIn" role="alert">{{ signIn }}してください。</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="result">
      <article class="panel">
        <h2>{{ result.title }}</h2>
        <template v-for="(block, index) in result.blocks" :key="index">
          <h3 v-if="block.kind === 'heading'">{{ block.text }}</h3>
          <p v-else-if="block.kind === 'paragraph'">{{ block.text }}</p>
          <ul v-else>
            <li v-for="(item, itemIndex) in block.items" :key="itemIndex">{{ item }}</li>
          </ul>
        </template>
      </article>
    </template>
    <ArticlePlayer v-show="result" ref="player" />
  </div>
</template>

<style scoped>
.composer {
  text-align: start;
}

input {
  flex: 1 1 12rem;
  min-width: 0;
}
</style>
