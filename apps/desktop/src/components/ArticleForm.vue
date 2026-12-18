<script setup lang="ts">
import { invoke } from "@tauri-apps/api/core";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Textarea from "primevue/textarea";
import { computed, ref } from "vue";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";

const props = defineProps<{ relayUrl: string | null }>();
const pending = defineModel<boolean>("pending", { required: true });
const title = ref("");
const content = ref("");
const publishedTo = ref("");
const eventId = ref("");
const error = ref("");
const canPublish = computed(
  () => !!props.relayUrl && !pending.value && !!title.value.trim() && !!content.value.trim(),
);

async function publish() {
  const relayUrl = props.relayUrl;
  if (!canPublish.value || !relayUrl) return;
  pending.value = true;
  eventId.value = "";
  error.value = "";
  try {
    eventId.value = await invoke<string>("publish_article", {
      relayUrl,
      title: title.value,
      content: content.value,
    });
    publishedTo.value = relayUrl;
    title.value = "";
    content.value = "";
  } catch (cause) {
    error.value = getErrorMessage(cause, ERROR_CODES.ARTICLE_FAILED);
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <form aria-labelledby="article-heading" @submit.prevent="publish">
    <h2 id="article-heading">記事を書く</h2>
    <label for="article-title">タイトル</label>
    <InputText id="article-title" v-model="title" fluid required :disabled="pending" />
    <label for="article-content">本文（Markdown）</label>
    <Textarea id="article-content" v-model="content" rows="5" fluid required :disabled="pending" />
    <small v-if="relayUrl">投稿先は {{ relayUrl }} です。</small>
    <div>
      <Button type="submit" :label="pending ? '投稿中…' : '記事を投稿'" :disabled="!canPublish" />
    </div>
    <output v-if="eventId"
      >{{ publishedTo }} に投稿しました。イベント ID は <code>{{ eventId }}</code> です。</output
    >
    <p v-if="error" role="alert">{{ error }}</p>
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
small,
output {
  overflow-wrap: anywhere;
}
</style>
