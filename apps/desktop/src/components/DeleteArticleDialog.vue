<script setup lang="ts">
import { Trash2 } from "@lucide/vue";
import { useMutation } from "@tanstack/vue-query";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import { ref } from "vue";
import { useRouter } from "vue-router";
import { deleteArticleMutation } from "../lib/articleQueries";
import type { Article } from "../lib/articles";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { useOwnArticle } from "../lib/useOwnArticle";

const props = defineProps<{ article: Article; relayUrl: string }>();
const deletable = useOwnArticle(() => props.article);
const visible = ref(false);
const router = useRouter();
const { mutate, isPending, isError, error, reset } = useMutation({
  ...deleteArticleMutation,
  onSuccess: () => router.replace({ name: "articles" }),
});

function open() {
  reset();
  visible.value = true;
}
</script>

<template>
  <template v-if="deletable">
    <Button
      type="button"
      text
      rounded
      severity="danger"
      aria-label="記事を削除"
      title="記事を削除"
      @click="open"
    >
      <Trash2 aria-hidden="true" />
    </Button>
    <Dialog
      v-model:visible="visible"
      modal
      header="記事を削除"
      :closable="!isPending"
      :close-on-escape="!isPending"
    >
      <p>「{{ article.title }}」を {{ relayUrl }} から削除します。</p>
      <p>他のリレーに転送された記事や、すでに読み込んだ端末の表示は消えないことがあります。</p>
      <p v-if="isError" role="alert">
        {{ getErrorMessage(error, ERROR_CODES.ARTICLE_DELETE_FAILED) }}
      </p>
      <template #footer>
        <Button
          type="button"
          label="キャンセル"
          severity="secondary"
          :disabled="isPending"
          @click="visible = false"
        />
        <Button
          type="button"
          label="削除"
          severity="danger"
          :loading="isPending"
          @click="mutate({ relayUrl, article: article.event })"
        />
      </template>
    </Dialog>
  </template>
</template>

<style scoped>
p {
  max-width: min(28rem, 80vw);
  overflow-wrap: anywhere;
}
[role="alert"] {
  color: var(--p-red-700);
}
</style>
