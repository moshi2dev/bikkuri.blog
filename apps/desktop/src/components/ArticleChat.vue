<script setup lang="ts">
import ComposerCard from "./ComposerCard.vue";
import { composerField } from "../styles/primevue";
import { computed, ref, watch } from "vue";
import { ArrowUp, Globe, Trash2 } from "@lucide/vue";
import Textarea from "primevue/textarea";
import IconButton from "./IconButton.vue";
import ModelPicker from "./ModelPicker.vue";
import { chatgpt, type Model } from "../lib/chatgpt";
import { signingOut } from "../lib/signIn";
import ChatMessage from "./ChatMessage.vue";
import ChatDock from "./ChatDock.vue";
import { recentConversation } from "../lib/conversation";
import { parseArticleDocument, type ArticleChatMessage } from "../lib/articleDocument";
import { createArticlePreview } from "../lib/articlePreview";
import type { Citation } from "../lib/citations";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { session } from "../lib/session";

const props = defineProps<{ prompt: string }>();
const models = ref<Model[]>([]);
const selectedModel = ref("");
const messageInput = ref(props.prompt);
const messages = ref<ArticleChatMessage[]>([]);
const webSearch = ref(true);
const errorMessage = ref("");
const loadingModels = ref(false);
const running = defineModel<boolean>("running", { required: true });
const busy = computed(() => running.value || signingOut.value);
const disabled = computed(() => busy.value || !session.value.canRunPrompts);

async function refreshModels() {
  loadingModels.value = true;
  errorMessage.value = "";
  try {
    const availableModels = await chatgpt.listModels();
    models.value = availableModels;
    if (!availableModels.some((model) => model.slug === selectedModel.value)) {
      selectedModel.value = availableModels[0]?.slug ?? "";
    }
  } catch (error) {
    errorMessage.value = getErrorMessage(error, ERROR_CODES.MODEL_LIST_FAILED);
  } finally {
    loadingModels.value = false;
  }
}

async function sendMessage() {
  const content = messageInput.value.trim();
  if (!content || !selectedModel.value || disabled.value) return;
  running.value = true;
  errorMessage.value = "";
  try {
    const user = { role: "user", content } as const;
    let text = "";
    let citations: Citation[] | undefined;
    const stream = chatgpt.runPrompt({
      model: selectedModel.value,
      webSearch: webSearch.value,
      messages: recentConversation(messages.value, user).map(({ role, content }) => ({
        role,
        content,
      })),
    });
    for await (const chunk of stream) {
      text += chunk.text;
      if (chunk.citations) citations = chunk.citations;
    }
    const article = parseArticleDocument(text);
    const preview = article && createArticlePreview(article);
    if (!preview) throw new Error(ERROR_CODES.INVALID_ARTICLE_RESULT);
    messages.value.push(user, { role: "assistant", content: text, preview, citations });
    messageInput.value = "";
  } catch (error) {
    errorMessage.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  } finally {
    running.value = false;
  }
}

function clearConversation() {
  messages.value = [];
  errorMessage.value = "";
}

watch(
  () => session.value.canRunPrompts,
  (allowed) => {
    if (allowed) void refreshModels();
  },
  { immediate: true },
);
</script>

<template>
  <section aria-label="チャット">
    <p v-if="!session.canRunPrompts">プラン利用を許可して再接続してください。</p>
    <p v-if="errorMessage" role="alert">{{ errorMessage }}</p>
    <ol aria-label="会話" aria-live="polite" :aria-busy="running">
      <ChatMessage v-for="(message, index) in messages" :key="index" :message="message" />
    </ol>
    <ChatDock>
      <ComposerCard actions-label="メッセージ操作" @submit="sendMessage">
        <Textarea
          class="message"
          :dt="composerField"
          fluid
          auto-resize
          v-model="messageInput"
          rows="2"
          aria-label="メッセージ"
          placeholder="メッセージを入力"
          maxlength="12000"
          required
          :disabled="disabled"
        />
        <template #actions>
          <IconButton
            :icon="Trash2"
            v-if="messages.length"
            label="会話をクリア"
            :disabled="busy"
            @click="clearConversation"
          />
          <IconButton
            :icon="Globe"
            label="Web 検索を使う"
            :aria-pressed="webSearch"
            :disabled="busy"
            @click="webSearch = !webSearch"
          />
          <ModelPicker
            v-model="selectedModel"
            :models="models"
            :loading="loadingModels"
            :disabled="disabled"
            @refresh="refreshModels"
          />
          <span v-if="running" role="status">返答を待っています…</span>
          <IconButton
            :icon="ArrowUp"
            type="submit"
            primary
            label="送信"
            :disabled="disabled || !selectedModel || !messageInput.trim()"
          />
        </template>
      </ComposerCard>
    </ChatDock>
  </section>
</template>

<style scoped>
.message {
  display: block;
  min-height: 4.35rem;
  max-height: 16rem;
}
ol {
  list-style: none;
  padding: 0;
}
</style>
