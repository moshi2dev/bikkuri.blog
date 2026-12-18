<script setup lang="ts">
import { ArrowUp, Globe, LoaderCircle, Trash2 } from "@lucide/vue";
import Button from "primevue/button";
import Textarea from "primevue/textarea";
import { computed, ref } from "vue";
import { chatgpt, type Model } from "../lib/chatgpt";
import { recentConversation, type Message } from "../lib/conversation";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { beginPrompt, session } from "../lib/session";
import { signingOut } from "../lib/signIn";
import { composerField } from "../styles/primevue";
import ChatDock from "./ChatDock.vue";
import ComposerCard from "./ComposerCard.vue";
import IconButton from "./IconButton.vue";
import ModelPicker from "./ModelPicker.vue";

const props = defineProps<{ context: string; models: Model[]; model: string }>();
const models = ref(props.models);
const selectedModel = ref(props.model);
const messageInput = ref("");
const messages = ref<Message[]>([]);
const webSearch = ref(false);
const error = ref("");
const loading = ref(false);
const running = ref(false);
const busy = computed(() => running.value || signingOut.value);
const disabled = computed(() => busy.value || !session.value.canRunPrompts);

async function refreshModels() {
  loading.value = true;
  try {
    models.value = await chatgpt.listModels();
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
  const finish = beginPrompt();
  error.value = "";
  const question = { role: "user", content } as const;
  const context = `記事本文:\n${props.context.slice(0, 10_000)}`;
  try {
    const reply = await chatgpt.runPrompt(
      {
        model: selectedModel.value,
        article: false,
        webSearch: webSearch.value,
        messages: recentConversation(messages.value, question, { role: "user", content: context }),
      },
      () => {},
    );
    if (!reply.text.trim()) throw new Error(ERROR_CODES.RESPONSE_FAILED);
    messages.value.push(question, { role: "assistant", content: reply.text });
    messageInput.value = "";
  } catch (cause) {
    error.value = getErrorMessage(cause, ERROR_CODES.REQUEST_FAILED);
  } finally {
    running.value = false;
    finish();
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
    <ol v-if="messages.length" class="history" aria-label="記事についての会話" aria-live="polite">
      <li v-for="(message, index) in messages" :key="index" :class="message.role">
        <span class="speaker">{{ message.role === "user" ? "質問：" : "返答：" }}</span>
        <span class="message-text">{{ message.content }}</span>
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
        aria-label="記事への質問"
        placeholder="記事について質問する"
        maxlength="12000"
        required
        :disabled="disabled"
        @keydown.ctrl.enter.exact="sendShortcut"
      />
      <template #actions>
        <IconButton
          v-if="messages.length"
          :icon="Trash2"
          label="会話をクリア"
          :disabled="busy"
          @click="messages = []"
        />
        <Button
          class="web-search"
          type="button"
          label="Web"
          aria-label="Web検索を使う"
          severity="secondary"
          text
          :aria-pressed="webSearch"
          :disabled="busy"
          @click="webSearch = !webSearch"
        >
          <template #icon><Globe :size="18" aria-hidden="true" /></template>
        </Button>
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
          :label="running ? '返答を待っています' : '送信'"
          aria-keyshortcuts="Control+Enter"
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
  box-shadow: none;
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
}
.history {
  display: grid;
  gap: 0.75rem;
  margin: 0;
  padding: 1rem;
  list-style: none;
}
.history li {
  --bubble-background: var(--p-surface-100);
  position: relative;
  justify-self: start;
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
.web-search[aria-pressed="true"] {
  background: var(--p-highlight-background);
  color: var(--p-highlight-color);
}
.chat-error {
  margin-inline: 1rem;
}
</style>
