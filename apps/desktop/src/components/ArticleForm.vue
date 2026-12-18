<script setup lang="ts">
import { ArrowUp } from "@lucide/vue";
import { useMutation } from "@tanstack/vue-query";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Textarea from "primevue/textarea";
import { computed, ref } from "vue";
import ComposerCard from "./ComposerCard.vue";
import InfoValue from "./InfoValue.vue";
import { publishArticleMutation } from "../lib/articleQueries";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { relayUrl } from "../lib/relaySettings";
import { composerField } from "../styles/primevue";

const title = ref("");
const content = ref("");
const {
  mutate,
  isPending: pending,
  isSuccess,
  isError,
  error,
  data: eventId,
  variables,
} = useMutation(publishArticleMutation);
const canPublish = computed(() => !pending.value && !!title.value.trim() && !!content.value.trim());

function publish() {
  if (!canPublish.value) return;
  mutate(
    { relayUrl: relayUrl.value, title: title.value, content: content.value },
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
      <Button type="submit" rounded label="記事を投稿" :loading="pending" :disabled="!canPublish">
        <template #icon><ArrowUp :size="18" /></template>
      </Button>
    </template>
  </ComposerCard>
  <div v-if="isSuccess" class="publication">
    <output>{{ variables?.relayUrl }} に投稿しました。</output>
    <InfoValue v-if="eventId" label="イベントID" :value="eventId" />
  </div>
  <p v-if="isError" role="alert">{{ getErrorMessage(error, ERROR_CODES.ARTICLE_FAILED) }}</p>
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
.publication {
  display: flex;
  align-items: center;
  margin-block-start: 0.75rem;
  overflow-wrap: anywhere;
}
</style>
