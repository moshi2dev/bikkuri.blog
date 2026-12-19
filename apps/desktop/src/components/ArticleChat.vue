<script setup lang="ts">
import { ArrowUp, LoaderCircle, RefreshCw, Trash2 } from "@lucide/vue";
import { webSearch } from "../lib/articleChatWebSearch";
import WebSearchButton from "./WebSearchButton.vue";
import Textarea from "primevue/textarea";
import { computed, onScopeDispose, ref } from "vue";
import { ai, type Model, type Reply } from "../lib/ai";
import {
  articleChatContext,
  articleRegenerationContext,
  parseArticleChatReply,
  type ArticleChanges,
} from "../lib/articleChatEdit";
import type { GeneratedArticle } from "../lib/articleDocument";
import {
  clearArticleConversation,
  readArticleConversation,
  saveArticleConversation,
} from "../lib/articleConversationCache";
import { recentConversation, type Message } from "../lib/conversation";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { session } from "../lib/session";
import { signingOut } from "../lib/signIn";
import { composerField } from "../styles/primevue";
import ChatAnswer from "./ChatAnswer.vue";
import ChatDock from "./ChatDock.vue";
import ComposerCard from "./ComposerCard.vue";
import IconButton from "./IconButton.vue";
import ModelPicker from "./ModelPicker.vue";

const props = defineProps<{
  articleId: string;
  article: GeneratedArticle;
  applyChanges: (changes: ArticleChanges) => void;
  regenerate: (reply: Reply) => void;
  models: Model[];
  model: string;
}>();
const models = ref(props.models);
const selectedModel = ref(props.model);
const messageInput = ref("");
const messages = ref<Message[]>(readArticleConversation(props.articleId));
const error = ref("");
const loading = ref(false);
const running = ref(false);
const regenerateMode = ref(false);
const busy = computed(() => running.value || signingOut.value);
const disabled = computed(() => busy.value || !session.value.canRunPrompts);
let disposed = false;
onScopeDispose(() => (disposed = true));

function clearConversation() {
  clearArticleConversation(props.articleId);
  messages.value = [];
}

async function refreshModels() {
  loading.value = true;
  try {
    models.value = await ai.listModels();
    if (!models.value.some(({ slug }) => slug === selectedModel.value))
      selectedModel.value = models.value[0]?.slug ?? "";
  } catch (cause) {
    error.value = getErrorMessage(cause, ERROR_CODES.MODEL_LIST_FAILED);
  } finally {
    loading.value = false;
  }
}

async function send() {
  const content = messageInput.value.trim();
  if (!content || !selectedModel.value || disabled.value) return;
  running.value = true;
  error.value = "";
  const question = { role: "user", content } as const;
  const article = props.article;
  const blocks = article.blocks;
  const css = article.css;
  const regenerating = regenerateMode.value;
  const context = regenerating ? articleRegenerationContext(article) : articleChatContext(article);
  try {
    const reply = await ai.runPrompt(
      {
        model: selectedModel.value,
        article: regenerating,
        webSearch: webSearch.value,
        messages: recentConversation(messages.value, question, { role: "user", content: context }),
      },
      () => {},
    );
    if (disposed) return;
    if (!reply.text.trim()) throw new Error(ERROR_CODES.RESPONSE_FAILED);
    const { answer, changes } = regenerating
      ? { answer: "記事を再生成しました。", changes: undefined }
      : parseArticleChatReply(reply.text, blocks.length);
    if (regenerating || changes?.edits.length || changes?.css) {
      if (props.article !== article || article.blocks !== blocks || article.css !== css)
        throw new Error(ERROR_CODES.INVALID_ARTICLE_RESULT);
      if (changes) props.applyChanges(changes);
      else props.regenerate(reply);
    }
    const updated: Message[] = [
      ...messages.value,
      question,
      { role: "assistant", content: answer || "記事を更新しました。" },
    ];
    saveArticleConversation(props.articleId, updated);
    messages.value = updated;
    messageInput.value = "";
    regenerateMode.value = false;
  } catch (cause) {
    error.value = getErrorMessage(cause, ERROR_CODES.REQUEST_FAILED);
  } finally {
    running.value = false;
  }
}

function sendShortcut(event: KeyboardEvent) {
  if (event.isComposing) return;
  event.preventDefault();
  if (!event.repeat) void send();
}
</script>

<template>
  <ChatDock>
    <template #actions>
      <IconButton
        :icon="RefreshCw"
        label="記事全体を再生成するモード"
        :aria-pressed="regenerateMode"
        :disabled="disabled"
        @click="regenerateMode = !regenerateMode"
      />
    </template>
    <ol v-if="messages.length" class="history" aria-label="記事についての会話" aria-live="polite">
      <li v-for="(message, index) in messages" :key="index" :class="message.role">
        <span class="speaker">{{ message.role === "user" ? "質問：" : "返答：" }}</span>
        <ChatAnswer v-if="message.role === 'assistant'" :content="message.content" />
        <span v-else class="message-text">{{ message.content }}</span>
      </li>
    </ol>
    <p v-if="error" role="alert" class="chat-error">{{ error }}</p>
    <ComposerCard class="chat-composer" actions-label="メッセージ操作" @submit="send">
      <Textarea
        class="message"
        v-model="messageInput"
        :dt="composerField"
        fluid
        auto-resize
        rows="2"
        :aria-label="regenerateMode ? '記事を再生成する指示' : '記事への質問'"
        :placeholder="regenerateMode ? '記事を再生成する指示' : '記事について質問する'"
        maxlength="12000"
        required
        :disabled="disabled"
        @keydown.ctrl.enter.exact="sendShortcut"
        @keydown.meta.enter.exact="sendShortcut"
      />
      <template #actions>
        <IconButton
          v-if="messages.length"
          :icon="Trash2"
          label="会話をクリア"
          :disabled="busy"
          @click="clearConversation"
        />
        <WebSearchButton :disabled="busy" />
        <ModelPicker
          v-model="selectedModel"
          :models="models"
          :loading="loading"
          :disabled="disabled"
          @refresh="refreshModels"
        />
        <IconButton
          :icon="running ? LoaderCircle : ArrowUp"
          type="submit"
          primary
          :label="running ? '返答を待っています' : regenerateMode ? '記事を再生成' : '送信'"
          aria-keyshortcuts="Control+Enter Meta+Enter"
          :aria-busy="running"
          :class="{ 'chat-sending': running }"
          :disabled="disabled || !selectedModel || !messageInput.trim()"
        />
      </template>
    </ComposerCard>
  </ChatDock>
</template>

<style scoped>
.chat-composer {
  border-radius: 0;
  background: var(--p-surface-0);
  box-shadow: none;
}
.history + .chat-composer {
  border-top: 1px solid var(--p-surface-200);
}
.chat-composer :deep(.p-toolbar-end) {
  flex-wrap: nowrap;
  column-gap: 0.5rem;
}
.chat-composer :deep(.p-select) {
  min-width: 0;
}
.chat-composer :deep(.p-toolbar-end > button) {
  flex-shrink: 0;
}
@media (prefers-reduced-motion: no-preference) {
  .chat-sending :deep(svg) {
    animation: chat-spin 0.8s linear infinite;
  }
}
@keyframes chat-spin {
  to {
    transform: rotate(360deg);
  }
}
.message {
  display: block;
  min-height: 4.35rem;
  max-height: 12rem;
  background: var(--p-surface-0);
}
.history {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  overflow-y: auto;
  gap: 0.75rem;
  margin: 0;
  padding: 1rem;
  padding-block-end: 1.5rem;
  list-style: none;
  background: var(--p-surface-50);
}
.history li {
  --bubble-background: var(--p-surface-100);
  position: relative;
  justify-self: start;
  min-width: 0;
  max-width: 90%;
  padding: 0.55rem 0.8rem;
  border-radius: var(--p-card-border-radius);
  background: var(--bubble-background);
}
.message-text {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.history li::before {
  content: "";
  position: absolute;
  bottom: 0.55rem;
  inset-inline-start: -0.4rem;
  width: 0.5rem;
  height: 0.65rem;
  background: var(--bubble-background);
  clip-path: polygon(100% 0, 100% 100%, 0 100%);
}
.history .user {
  --bubble-background: var(--p-surface-200);
  justify-self: end;
}
.history .user::before {
  inset-inline: auto -0.4rem;
  transform: scaleX(-1);
}
.speaker {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.chat-error {
  margin-inline: 1rem;
}
</style>
