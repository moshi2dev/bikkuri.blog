<script setup lang="ts">
import { ref, watch } from "vue";
import ArticleSection from "../components/ArticleSection.vue";
import BikkuriBangButton from "../components/BikkuriBangButton.vue";
import { ArrowUp, Globe, Trash2 } from "@lucide/vue";
import AppButton from "../components/AppButton.vue";
import AppLayout from "../components/AppLayout.vue";
import AccountMenu from "../components/AccountMenu.vue";
import ModelPicker from "../components/ModelPicker.vue";
import { chatgpt, type Model } from "../lib/chatgpt";
import { signingOut } from "../lib/signIn";
import { messageSegments } from "../lib/citations";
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
  if (!content || !selectedModel.value || running.value) return;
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
        :disabled="!session.canRunPrompts || running || signingOut"
      />
      <div class="controls actions">
        <AppButton
          v-if="messages.length"
          variant="icon"
          aria-label="会話をクリア"
          title="会話をクリア"
          :disabled="running || signingOut"
          @click="clearConversation"
          ><Trash2 :size="18"
        /></AppButton>
        <AppButton
          variant="icon"
          aria-label="Web 検索を使う"
          title="Web 検索を使う"
          :aria-pressed="webSearch"
          :disabled="running || signingOut"
          @click="webSearch = !webSearch"
        >
          <Globe :size="18" />
        </AppButton>
        <ModelPicker
          v-model="selectedModel"
          :models="models"
          :loading="loadingModels"
          :disabled="!session.canRunPrompts || running || signingOut"
          @refresh="refreshModels"
        />
        <span v-if="running" role="status">返答を待っています…</span>
        <AppButton
          type="submit"
          variant="primary"
          aria-label="送信"
          :disabled="
            !session.canRunPrompts ||
            !selectedModel ||
            !messageInput.trim() ||
            running ||
            signingOut
          "
        >
          <ArrowUp :size="20" />
        </AppButton>
      </div>
    </form>
    <p v-if="errorMessage || sessionError" role="alert">{{ errorMessage || sessionError }}</p>
    <ol aria-live="polite">
      <li v-for="(message, index) in messages" :key="index">
        <p>{{ message.role === "user" ? "あなた" : "ChatGPT" }}</p>
        <pre>
            <template
              v-for="(segment, segmentIndex) in messageSegments(message.content, message.citations)"
              :key="segmentIndex"
            >
              <a
                v-if="segment.url"
                :href="segment.url"
                :title="segment.title"
                target="_blank"
                rel="noreferrer"
                >{{ segment.text }}</a
              >
              <template v-else>{{ segment.text }}</template>
            </template>
          </pre>
      </li>
    </ol>
  </AppLayout>
</template>

<style scoped>
.composer {
  display: grid;
  gap: 0.5rem;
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
  border: 0;
  background: transparent;
}

.actions {
  justify-content: end;
}

.actions [role="status"] {
  font-size: 0.875rem;
}

ol {
  padding: 0;
  list-style: none;
  line-height: 1.85;
}
li {
  margin-block: 1.5rem;
}
li p {
  font-weight: 650;
  margin: 0 0 0.35rem;
}
pre {
  font: inherit;
  white-space: pre-wrap;
  margin: 0;
}
</style>
