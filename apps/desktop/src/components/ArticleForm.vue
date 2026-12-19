<script setup lang="ts">
import { ArrowUp } from "@lucide/vue";
import { useMutation } from "@tanstack/vue-query";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Textarea from "primevue/textarea";
import * as v from "valibot";
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import ComposerCard from "./ComposerCard.vue";
import TipRecipientField from "./TipRecipientField.vue";
import { publishArticleMutation } from "../lib/articleQueries";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { rememberRecipient } from "../lib/recipientHistory";
import { relayUrl } from "../lib/relaySettings";
import { tipAddress } from "../lib/tip";
import { composerField } from "../styles/primevue";

const title = ref("");
const content = ref("");
const recipient = ref("");
const tipRecipient = computed(() => recipient.value.trim() || undefined);
const recipientError = computed(() =>
  tipRecipient.value && !v.is(tipAddress, tipRecipient.value)
    ? getErrorMessage(ERROR_CODES.INVALID_TIP_RECIPIENT, ERROR_CODES.ARTICLE_FAILED)
    : "",
);
const router = useRouter();
const {
  mutate,
  isPending: pending,
  isError,
  error,
} = useMutation({
  ...publishArticleMutation,
  onSuccess(address, post) {
    rememberRecipient(post.tipRecipient);
    return router.replace({
      name: "article-published",
      params: { address },
      query: { relay: post.relayUrl, title: post.title.trim().slice(0, 200) },
    });
  },
});
const canPublish = computed(
  () => !pending.value && !!title.value.trim() && !!content.value.trim() && !recipientError.value,
);

function publish() {
  if (!canPublish.value) return;
  mutate({
    relayUrl: relayUrl.value,
    title: title.value,
    content: content.value,
    tipRecipient: tipRecipient.value,
  });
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
    <TipRecipientField
      v-model="recipient"
      class="recipient-field"
      :error="recipientError"
      :disabled="pending"
    />
    <template #actions>
      <Button type="submit" label="記事を投稿" :loading="pending" :disabled="!canPublish">
        <template #icon><ArrowUp :size="18" /></template>
      </Button>
    </template>
  </ComposerCard>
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
.recipient-field {
  margin: 0.75rem;
}
</style>
