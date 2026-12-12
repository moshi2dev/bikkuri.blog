<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { loadChatGptModels, type ChatGptModel } from "../auth/chatgpt-models";
import { articleEndpoint, type Article } from "./article";
import { readArticleEvents } from "./article-events";
import ArticlePlayer from "./ArticlePlayer.vue";
import type { WebSource } from "./source";

const props = defineProps<{ osuConnected: boolean }>();
const topic = ref("");
const models = ref<ChatGptModel[]>([]);
const model = ref("");
const loadingModels = ref(false);
const modelError = ref("");
const result = ref<Article>();
const sources = ref<WebSource[]>([]);
const musicPreference = ref<{ topic: string; enabled: boolean }>();
const withMusic = computed({
  get() {
    return musicPreference.value?.topic === topic.value
      ? musicPreference.value.enabled
      : /(?:\bosu\b|pp譜面)/i.test(topic.value);
  },
  set(enabled: boolean) {
    musicPreference.value = { topic: topic.value, enabled };
  },
});
const pending = ref(false);
const selecting = ref(false);
const error = ref("");
const signIn = ref("");
const player = useTemplateRef("player");
let active: AbortController | undefined;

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
  if (
    pending.value ||
    !model.value ||
    !topic.value.trim() ||
    (withMusic.value && !props.osuConnected)
  )
    return;
  const music = withMusic.value;
  pending.value = true;
  selecting.value = false;
  result.value = undefined;
  sources.value = [];
  error.value = "";
  signIn.value = "";
  const id = crypto.randomUUID();
  const controller = new AbortController();
  active = controller;
  if (music) player.value?.prepare(id);
  else player.value?.stop();
  try {
    const response = await fetch(articleEndpoint(id), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic: topic.value, model: model.value, withMusic: music }),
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
    if (music) {
      selecting.value = true;
      await nextTick();
      if (!controller.signal.aborted) await player.value?.select(controller.signal);
    }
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
      <label class="music-option">
        <input v-model="withMusic" type="checkbox" :disabled="pending" />
        osu!の曲も選ぶ
      </label>
      <button
        class="primary"
        type="submit"
        :disabled="pending || !model || !topic.trim() || (withMusic && !osuConnected)"
      >
        {{
          pending
            ? selecting
              ? "選曲中…"
              : sources.length
                ? "生成中…"
                : "Web調査中…"
            : "ChatGPTで生成"
        }}
      </button>
      <button v-if="pending" type="button" @click="cancel">生成中止</button>
    </form>
    <p v-if="modelError" role="alert">{{ modelError }}</p>
    <p v-if="signIn" role="alert">{{ signIn }}してください。</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="withMusic && !osuConnected" role="status">選曲するにはosu!にログインしてください。</p>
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
        <footer v-if="sources.length">
          <h3>出典</h3>
          <ul>
            <li v-for="source in sources" :key="source.url">
              <a :href="source.url" target="_blank" rel="noopener noreferrer">{{
                source.title || source.url
              }}</a>
            </li>
          </ul>
        </footer>
      </article>
    </template>
    <ArticlePlayer v-show="selecting" ref="player" />
  </div>
</template>

<style scoped>
.composer {
  text-align: start;
}

input[type="text"],
input:not([type]) {
  flex: 1 1 12rem;
  min-width: 0;
}

.music-option {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}
</style>
