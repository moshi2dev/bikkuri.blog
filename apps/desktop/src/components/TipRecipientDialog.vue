<script setup lang="ts">
import { Wallet } from "@lucide/vue";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import * as v from "valibot";
import { computed, ref } from "vue";
import IconButton from "./IconButton.vue";
import TipRecipientField from "./TipRecipientField.vue";
import { changeTipRecipientMutation } from "../lib/articleQueries";
import type { Article } from "../lib/articles";
import { nostrPubkey } from "../lib/author";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { rememberRecipient } from "../lib/recipientHistory";
import { tipAddress } from "../lib/tip";

const props = defineProps<{ article: Article; relayUrl: string }>();
const { data: pubkey } = useQuery({
  queryKey: ["nostr-pubkey"],
  queryFn: nostrPubkey,
  staleTime: Infinity,
});
// d タグのない記事は同じアドレスで置き換えられないため、変更の対象にしない。
const editable = computed(
  () => props.article.d !== undefined && props.article.pubkey === pubkey.value,
);
const visible = ref(false);
const recipient = ref("");
const tipRecipient = computed(() => recipient.value.trim() || undefined);
const recipientError = computed(() =>
  tipRecipient.value && !v.is(tipAddress, tipRecipient.value)
    ? getErrorMessage(ERROR_CODES.INVALID_TIP_RECIPIENT, ERROR_CODES.TIP_RECIPIENT_CHANGE_FAILED)
    : "",
);
const client = useQueryClient();
const { mutate, isPending, isError, error, reset } = useMutation({
  ...changeTipRecipientMutation,
  async onSuccess(_, change) {
    rememberRecipient(change.tipRecipient);
    visible.value = false;
    await client.invalidateQueries({
      queryKey: ["articles", change.relayUrl, props.article.address],
    });
  },
});
const unchanged = computed(
  () =>
    (tipRecipient.value ?? "").toLowerCase() === (props.article.tipRecipient ?? "").toLowerCase(),
);

function open() {
  recipient.value = props.article.tipRecipient ?? "";
  reset();
  visible.value = true;
}

function submit() {
  if (isPending.value || recipientError.value || unchanged.value) return;
  mutate({
    relayUrl: props.relayUrl,
    article: props.article.event,
    tipRecipient: tipRecipient.value,
  });
}
</script>

<template>
  <template v-if="editable">
    <IconButton :icon="Wallet" label="送金先を変更" @click="open" />
    <Dialog
      v-model:visible="visible"
      modal
      header="送金先を変更"
      :closable="!isPending"
      :close-on-escape="!isPending"
    >
      <form id="tip-recipient-form" class="tip-recipient-form" @submit.prevent="submit">
        <TipRecipientField v-model="recipient" :error="recipientError" :disabled="isPending" />
        <p v-if="isError" role="alert">
          {{ getErrorMessage(error, ERROR_CODES.TIP_RECIPIENT_CHANGE_FAILED) }}
        </p>
      </form>
      <template #footer>
        <Button
          type="button"
          label="キャンセル"
          severity="secondary"
          :disabled="isPending"
          @click="visible = false"
        />
        <Button
          type="submit"
          form="tip-recipient-form"
          label="変更"
          :loading="isPending"
          :disabled="!!recipientError || unchanged"
        />
      </template>
    </Dialog>
  </template>
</template>

<style scoped>
.tip-recipient-form {
  width: min(28rem, 80vw);
}
.tip-recipient-form [role="alert"] {
  color: var(--p-red-700);
}
</style>
