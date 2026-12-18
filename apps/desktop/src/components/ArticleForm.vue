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
import { publishArticleMutation } from "../lib/articleQueries";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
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
    <div class="recipient-field">
      <label for="tip-recipient">びっくりバンの送金先（任意）</label>
      <InputText
        id="tip-recipient"
        v-model="recipient"
        placeholder="0x…"
        autocomplete="off"
        spellcheck="false"
        aria-describedby="recipient-hint"
        :invalid="!!recipientError"
        :disabled="pending"
        fluid
      />
      <small v-if="recipientError" id="recipient-hint" role="alert">{{ recipientError }}</small>
      <small v-else id="recipient-hint">
        入力したアドレスは記事と一緒に公開されます。空欄にすると投げ銭を受け取れません。
      </small>
    </div>
    <template #actions>
      <Button type="submit" rounded label="記事を投稿" :loading="pending" :disabled="!canPublish">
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
  display: grid;
  gap: 0.35rem;
  margin: 0.75rem;
  font-size: 0.9rem;
}
.recipient-field small {
  color: var(--p-text-muted-color);
}
.recipient-field [role="alert"] {
  color: var(--p-red-700);
}
</style>
