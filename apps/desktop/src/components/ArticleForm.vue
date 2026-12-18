<script setup lang="ts">
import { invoke } from "@tauri-apps/api/core";
import { ArrowUp } from "@lucide/vue";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Textarea from "primevue/textarea";
import { computed, ref } from "vue";
import ComposerCard from "./ComposerCard.vue";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { relayUrl } from "../lib/relaySettings";
import { composerField } from "../styles/primevue";

const pending = ref(false);
const title = ref("");
const content = ref("");
const imageUrl = ref("");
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
      imageUrl: imageUrl.value.trim() || null,
    });
    publishedTo.value = destination;
    title.value = "";
    content.value = "";
    imageUrl.value = "";
  } catch (cause) {
    error.value = getErrorMessage(cause, ERROR_CODES.ARTICLE_FAILED);
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <ComposerCard actions-label="投稿操作" @submit="publish">
    <InputText
      class="title-field"
      aria-label="タイトル"
      placeholder="タイトル"
      v-model="title"
      :dt="composerField"
      fluid
      required
      :disabled="pending"
    />
    <Textarea
      class="prompt-field"
      aria-label="プロンプト"
      placeholder="プロンプト"
      v-model="content"
      rows="5"
      auto-resize
      maxlength="12000"
      :dt="composerField"
      fluid
      required
      :disabled="pending"
    />
    <template #actions>
      <InputText
        v-model="imageUrl"
        type="url"
        aria-label="OGP画像URL"
        placeholder="OGP画像URL"
        :dt="composerField"
        :disabled="pending"
      />
      <Button type="submit" rounded label="記事を投稿" :loading="pending" :disabled="!canPublish">
        <template #icon><ArrowUp :size="18" /></template>
      </Button>
    </template>
  </ComposerCard>
  <output v-if="eventId"
    >{{ publishedTo }} に投稿しました。イベント ID は <code>{{ eventId }}</code> です。</output
  >
  <p v-if="error" role="alert">{{ error }}</p>
</template>

<style scoped>
.title-field {
  font-size: 1.25rem;
  font-weight: 650;
}
.prompt-field {
  display: block;
  min-height: 8rem;
  max-height: 22rem;
}
output {
  display: block;
  margin-block-start: 0.75rem;
  overflow-wrap: anywhere;
}
</style>
