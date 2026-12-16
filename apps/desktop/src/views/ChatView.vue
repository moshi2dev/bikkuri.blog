<script setup lang="ts">
import { computed, ref, watch } from "vue";
import ArticleSection from "../components/ArticleSection.vue";
import BikkuriBangButton from "../components/BikkuriBangButton.vue";
import { ArrowUp, Globe, Trash2 } from "@lucide/vue";
import AppButton from "../components/AppButton.vue";
import AppLayout from "../components/AppLayout.vue";
import AccountMenu from "../components/AccountMenu.vue";
import ModelPicker from "../components/ModelPicker.vue";
import { chatgpt, type Model } from "../lib/chatgpt";
import { signingOut } from "../lib/signIn";
import ChatMessage from "../components/ChatMessage.vue";
import { recentConversation, type Message } from "../lib/conversation";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { session, sessionError } from "../lib/session";

const models = ref<Model[]>([]);
const selectedModel = ref("");
const messageInput = ref("");
const messages = ref<Message[]>([]);
const webSearch = ref(true);
const errorMessage = ref("");
const loadingModels = ref(false);
const running = ref(false);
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
    const user: Message = { role: "user", content };
    const reply = ref<Message>({ role: "assistant", content: "" });
    const stream = chatgpt.runPrompt({
      model: selectedModel.value,
      webSearch: webSearch.value,
      messages: recentConversation(messages.value, user),
    });
    for await (const chunk of stream) {
      if (!reply.value.content) {
        messages.value.push(user, reply.value);
        messageInput.value = "";
      }
      reply.value.content += chunk.text;
      if (chunk.citations) reply.value.citations = chunk.citations;
    }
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
  <AppLayout>
    <template #actions><AccountMenu :running="running" /></template>
    <h1>チャット</h1>
    <ArticleSection />
    <BikkuriBangButton />
    <p v-if="!session.canRunPrompts">プラン利用を許可して再接続してください。</p>
    <form class="composer" @submit.prevent="sendMessage">
      <textarea
        v-model="messageInput"
        rows="2"
        aria-label="メッセージ"
        placeholder="メッセージを入力"
        maxlength="12000"
        required
        :disabled="disabled"
      />
      <div class="controls actions">
        <AppButton
          :icon="Trash2"
          v-if="messages.length"
          label="会話をクリア"
          :disabled="busy"
          @click="clearConversation"
        />
        <AppButton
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
        <AppButton
          :icon="ArrowUp"
          type="submit"
          variant="primary"
          label="送信"
          :disabled="disabled || !selectedModel || !messageInput.trim()"
        />
      </div>
    </form>
    <p v-if="errorMessage || sessionError" role="alert">{{ errorMessage || sessionError }}</p>
    <ol aria-live="polite">
      <ChatMessage v-for="(message, index) in messages" :key="index" :message="message" />
    </ol>
  </AppLayout>
</template>

<style scoped>
.composer {
  padding: clamp(0.65rem, 2vw, 0.9rem);
  border: 1px solid #e9e5eb;
  border-radius: var(--radius-surface);
  background: var(--surface);
  box-shadow: var(--elevation);
}

h1 {
  margin: 0 0 1.35rem;
  font-size: clamp(1.45rem, 4vw, 1.95rem);
  line-height: 1.3;
}

.composer > textarea {
  width: 100%;
  min-height: 4.35rem;
  max-height: 16rem;
  resize: none;
  field-sizing: content;
  display: block;
}

.actions [role="status"] {
  font-size: 0.875rem;
}

ol {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
  margin-block: 1.75rem;
  padding: 0;
  list-style: none;
}
</style>
