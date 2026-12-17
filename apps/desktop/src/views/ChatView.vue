<script setup lang="ts">
import { ref, watch } from "vue";
import ArticleForm from "../components/ArticleForm.vue";
import ArticleList from "../components/ArticleList.vue";
import BikkuriBangButton from "../components/BikkuriBangButton.vue";
import { chatgpt, type Model } from "../lib/chatgpt";
import { signIn, signingIn, signOut, signingOut, statusMessage } from "../lib/signIn";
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
  <main>
    <h1>bikkuri.blog</h1>
    <ArticleForm />
    <ArticleList />
    <BikkuriBangButton />

    <section>
      <p>{{ session.email ?? "接続済み" }}</p>
      <button
        v-if="!session.canRunPrompts"
        type="button"
        :disabled="signingIn || signingOut"
        @click="signIn"
      >
        再接続
      </button>
      <button type="button" :disabled="running || signingIn || signingOut" @click="signOut">
        サインアウト
      </button>
      <p v-if="statusMessage" role="status" aria-live="polite">{{ statusMessage }}</p>
    </section>

    <section>
      <p v-if="!session.canRunPrompts">プラン利用を許可して再接続してください。</p>
      <label for="model">モデル</label>
      <select
        id="model"
        v-model="selectedModel"
        :disabled="
          !session.canRunPrompts || loadingModels || running || signingOut || models.length === 0
        "
      >
        <option v-for="model in models" :key="model.slug" :value="model.slug">
          {{ model.displayName }}
        </option>
      </select>
      <button
        type="button"
        :disabled="!session.canRunPrompts || loadingModels || running || signingOut"
        @click="refreshModels"
      >
        {{ loadingModels ? "取得中…" : "モデル更新" }}
      </button>
      <label>
        <input v-model="webSearch" type="checkbox" :disabled="running || signingOut" />
        Web 検索を使う
      </label>
      <button
        v-if="messages.length"
        type="button"
        :disabled="running || signingOut"
        @click="clearConversation"
      >
        会話をクリア
      </button>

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

      <form @submit.prevent="sendMessage">
        <label for="message">メッセージ</label>
        <textarea
          id="message"
          v-model="messageInput"
          rows="4"
          maxlength="12000"
          required
          :disabled="!session.canRunPrompts || running || signingOut"
        />
        <button
          type="submit"
          :disabled="!session.canRunPrompts || !selectedModel || !messageInput.trim() || running"
        >
          {{ running ? "返答を待っています…" : "送信" }}
        </button>
      </form>
    </section>

    <p v-if="errorMessage || sessionError" role="alert">{{ errorMessage || sessionError }}</p>
  </main>
</template>
