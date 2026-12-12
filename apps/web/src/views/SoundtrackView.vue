<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from "vue";
import { articleEndpoint, isArticle, type Article } from "../soundtrack/article";
import ArticlePlayer from "../soundtrack/ArticlePlayer.vue";

const topic = ref("");
const result = ref<Article>();
const pending = ref(false);
const error = ref("");
const signIn = ref("");
const player = useTemplateRef("player");

async function generate() {
  if (pending.value || !topic.value.trim()) return;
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
      body: JSON.stringify({ topic: topic.value }),
    });
    const data: unknown = await response.json();
    if (response.status === 401) {
      signIn.value =
        typeof data === "object" &&
        data !== null &&
        "error" in data &&
        data.error === "osu_required"
          ? "osu!にログイン"
          : "ChatGPTにログイン";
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
  <main class="page">
    <header class="masthead">
      <span class="wordmark">bikkuri.blog</span>
      <RouterLink class="pill" to="/">ホーム</RouterLink>
    </header>
    <div class="demo">
      <h1>記事を生成</h1>
      <form class="panel controls" @submit.prevent="generate">
        <label for="topic">テーマ</label>
        <input id="topic" v-model="topic" maxlength="500" required />
        <button class="primary" type="submit" :disabled="pending || !topic.trim()">
          {{ pending ? "生成中…" : "ChatGPTで生成" }}
        </button>
      </form>
      <p v-if="signIn" role="alert"><RouterLink to="/">{{ signIn }}</RouterLink></p>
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
  </main>
</template>

<style scoped>
.demo {
  width: min(100%, 44rem);
  margin: clamp(2rem, 8vw, 5rem) auto 0;
}

input {
  flex: 1 1 12rem;
  min-width: 0;
}
</style>
