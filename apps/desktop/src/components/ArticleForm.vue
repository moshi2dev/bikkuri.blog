<script setup lang="ts">
import { invoke } from "@tauri-apps/api/core";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Textarea from "primevue/textarea";
import { computed, ref } from "vue";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { relayUrl } from "../lib/relaySettings";

const pending = ref(false);
const title = ref("");
const content = ref("");
const publishedTo = ref("");
const eventId = ref("");
const error = ref("");
const canPublish = computed(() => !pending.value && !!title.value.trim() && !!content.value.trim());

async function publish() {
  const destination = relayUrl.value;
  if (!canPublish.value) return;
  pending.value = true;
  eventId.value = "";
  error.value = "";
  try {
    eventId.value = await invoke<string>("publish_article", {
      relayUrl: destination,
      title: title.value,
      content: content.value,
    });
    publishedTo.value = destination;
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
  <form @submit.prevent="publish">
    <label for="article-title">タイトル</label>
    <InputText id="article-title" v-model="title" fluid required :disabled="pending" />
    <label for="article-content">プロンプト</label>
    <Textarea
      id="article-content"
      v-model="content"
      rows="5"
      maxlength="12000"
      fluid
      required
      :disabled="pending"
    />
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
p {
  margin: 0;
}
output {
  overflow-wrap: anywhere;
}
</style>
