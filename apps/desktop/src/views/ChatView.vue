<script setup lang="ts">
import { ref, watch } from "vue";
import BikkuriBangButton from "../components/BikkuriBangButton.vue";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { signIn, signingIn, statusMessage } from "../lib/signIn";
import { messageSegments, type Citation } from "../lib/citations";
import { recentConversation, type Message } from "../lib/conversation";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { devReply } from "../mock/devReply";
import { session, signedOut, sessionError } from "../lib/session";

type Model = {
  slug: string;
  displayName: string;
};

const devStream = import.meta.env.DEV && import.meta.env.VITE_MOCK_STREAM === "true";
const models = ref<Model[]>([]);
const selectedModel = ref("");
const messageInput = ref("");
const messages = ref<Message[]>([]);
const webSearch = ref(true);
const errorMessage = ref("");
const loadingModels = ref(false);
const running = ref(false);
const signingOut = ref(false);

async function invokeCommand<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw new Error(typeof error === "string" ? error : ERROR_CODES.REQUEST_FAILED);
  }
}

async function refreshModels() {
  if (devStream) {
    models.value = [{ slug: "dev", displayName: "開発用サンプル" }];
    selectedModel.value = "dev";
    return;
  }
  loadingModels.value = true;
  errorMessage.value = "";
  try {
    const availableModels = await invokeCommand<Model[]>("list_models");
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

async function signOut() {
  if (running.value || signingOut.value) return;
  signingOut.value = true;
  errorMessage.value = "";
  try {
    const result = await invokeCommand<{ remoteRevocationConfirmed: boolean }>("sign_out");
    session.value = signedOut;
    statusMessage.value = result.remoteRevocationConfirmed
      ? "サインアウトしました。"
      : "端末からサインアウトしました。OpenAI 側の失効は確認できませんでした。";
  } catch (error) {
    errorMessage.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  } finally {
    signingOut.value = false;
  }
}

async function sendMessage() {
  const content = messageInput.value.trim();
  if (!content || !selectedModel.value || running.value) return;
  running.value = true;
  errorMessage.value = "";
  try {
    if (devStream) {
      const reply = ref<Message>({ role: "assistant", content: "" });
      messages.value.push({ role: "user", content }, reply.value);
      messageInput.value = "";
      for await (const chunk of devReply()) reply.value.content += chunk;
      return;
    }
    const result = await invokeCommand<{ text: string; citations: Citation[] }>("run_prompt", {
      model: selectedModel.value,
      webSearch: webSearch.value,
      messages: recentConversation(messages.value, { role: "user", content }),
    });
    messages.value.push(
      { role: "user", content },
      { role: "assistant", content: result.text, citations: result.citations },
    );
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
  <main>
    <h1>bikkuri.blog</h1>
    <BikkuriBangButton />

    <section :inert="!isTauri()">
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
        :disabled="devStream || !session.canRunPrompts || loadingModels || running || signingOut"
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
