<script setup lang="ts">
import { invoke } from "@tauri-apps/api/core";
import { ArrowUp } from "@lucide/vue";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Textarea from "primevue/textarea";
import { useToast } from "primevue/usetoast";
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import ComposerCard from "./ComposerCard.vue";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { relayUrl } from "../lib/relaySettings";
import { composerField } from "../styles/primevue";

const pending = ref(false);
const title = ref("");
const content = ref("");
const error = ref("");
const router = useRouter();
const toast = useToast();
const canPublish = computed(() => !pending.value && !!title.value.trim() && !!content.value.trim());

async function publish() {
  const destination = relayUrl.value;
  if (!canPublish.value) return;
  pending.value = true;
  error.value = "";
  try {
    const address = await invoke<string>("publish_article", {
      relayUrl: destination,
      title: title.value,
      content: content.value,
    });
    await router.replace({ name: "article", params: { address }, query: { relay: destination } });
    toast.add({ severity: "success", summary: "記事を投稿しました", life: 4000 });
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
      <Button type="submit" rounded label="記事を投稿" :loading="pending" :disabled="!canPublish">
        <template #icon><ArrowUp :size="18" /></template>
      </Button>
    </template>
  </ComposerCard>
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
</style>
