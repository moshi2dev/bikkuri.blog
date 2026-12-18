<script setup lang="ts">
import { useMutation } from "@tanstack/vue-query";
import { computed, ref } from "vue";
import { publishArticleMutation } from "../lib/articleQueries";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";

const props = defineProps<{ relayUrl: string | null }>();
const title = ref("");
const content = ref("");
const {
  mutate,
  isPending,
  isError,
  error,
  data: eventId,
  variables,
} = useMutation(publishArticleMutation);
const canPublish = computed(
  () => !!props.relayUrl && !isPending.value && !!title.value.trim() && !!content.value.trim(),
);

function publish() {
  if (!canPublish.value || !props.relayUrl) return;
  mutate(
    { relayUrl: props.relayUrl, title: title.value, content: content.value },
    {
      onSuccess() {
        title.value = "";
        content.value = "";
      },
    },
  );
}
</script>

<template>
  <form aria-labelledby="article-heading" @submit.prevent="publish">
    <h2 id="article-heading">記事を書く</h2>
    <label for="article-title">タイトル</label>
    <input id="article-title" v-model="title" required :disabled="isPending" />
    <label for="article-content">本文（Markdown）</label>
    <textarea id="article-content" v-model="content" rows="5" required :disabled="isPending" />
    <small v-if="relayUrl">投稿先は {{ relayUrl }} です。</small>
    <button type="submit" :disabled="!canPublish">
      {{ isPending ? "投稿中…" : "記事を投稿" }}
    </button>
    <output v-if="eventId"
      >{{ variables?.relayUrl }} に投稿しました。イベント ID は
      <code>{{ eventId }}</code> です。</output
    >
    <p v-if="isError" role="alert">{{ getErrorMessage(error, ERROR_CODES.ARTICLE_FAILED) }}</p>
  </form>
</template>

<style scoped>
form {
  display: grid;
  gap: 0.5rem;
  max-width: 40rem;
  margin: 1.5rem 0;
}
h2,
p {
  margin: 0;
}
input,
textarea {
  min-width: 0;
  padding: 0.5rem;
  font: inherit;
}
button {
  justify-self: start;
  padding: 0.4rem 0.8rem;
}
small,
output {
  overflow-wrap: anywhere;
}
</style>
