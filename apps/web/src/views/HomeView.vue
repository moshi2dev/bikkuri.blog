<script setup lang="ts">
import { onMounted, ref } from "vue";
import OsuSignIn from "../auth/OsuSignIn.vue";

type Session = {
  connected: boolean;
  email: string | null;
  canRunPrompts: boolean;
};

type Model = {
  slug: string;
  displayName: string;
};

type Message = {
  role: "user" | "assistant";
  content: string;
};

const session = ref<Session>({ connected: false, email: null, canRunPrompts: false });
const models = ref<Model[]>([]);
const selectedModel = ref("");
const messageInput = ref("");
const messages = ref<Message[]>([]);
const statusMessage = ref("");
const errorMessage = ref("");
const loadingModels = ref(false);
const running = ref(false);
const signingOut = ref(false);

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "リクエストに失敗しました。");
  return data;
}

async function refreshSession() {
  session.value = await requestJson<Session>("/api/chatgpt/session");
  if (session.value.canRunPrompts) await refreshModels();
}

async function refreshModels() {
  loadingModels.value = true;
  errorMessage.value = "";
  try {
    const data = await requestJson<{ models: Model[] }>("/api/chatgpt/models");
    models.value = data.models;
    if (!data.models.some((model) => model.slug === selectedModel.value)) {
      selectedModel.value = data.models[0]?.slug ?? "";
    }
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "モデルを取得できませんでした。";
  } finally {
    loadingModels.value = false;
  }
}

async function signIn() {
  statusMessage.value = "ChatGPT の認証ページへ移動します。";
  errorMessage.value = "";
  try {
    const data = await requestJson<{ authorizationUrl: string }>("/api/chatgpt/sign-in", {
      method: "POST",
    });
    window.location.assign(data.authorizationUrl);
  } catch (error) {
    statusMessage.value = "";
    errorMessage.value =
      error instanceof Error ? error.message : "ChatGPT に接続できませんでした。";
  }
}

async function signOut() {
  if (running.value || signingOut.value) return;
  signingOut.value = true;
  errorMessage.value = "";
  try {
    const result = await requestJson<{ remoteRevocationConfirmed: boolean }>(
      "/api/chatgpt/sign-out",
      { method: "POST" },
    );
    session.value = { connected: false, email: null, canRunPrompts: false };
    models.value = [];
    selectedModel.value = "";
    messages.value = [];
    statusMessage.value = result.remoteRevocationConfirmed
      ? "サインアウトしました。"
      : "端末からサインアウトしました。OpenAI 側の失効は確認できませんでした。";
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "接続を解除できませんでした。";
  } finally {
    signingOut.value = false;
  }
}

function recentConversation(nextMessage: Message): Message[] {
  const recentTurns: Message[] = [];
  let totalCharacters = nextMessage.content.length;

  for (let index = messages.value.length - 1; index > 0; index -= 2) {
    const userMessage = messages.value[index - 1];
    const assistantMessage = messages.value[index];
    const turnCharacters = userMessage.content.length + assistantMessage.content.length;
    if (recentTurns.length >= 38 || totalCharacters + turnCharacters > 48_000) break;
    recentTurns.unshift(userMessage, assistantMessage);
    totalCharacters += turnCharacters;
  }

  return [...recentTurns, nextMessage];
}

async function sendMessage() {
  const content = messageInput.value.trim();
  if (!content || !selectedModel.value || running.value) return;
  running.value = true;
  errorMessage.value = "";
  try {
    const data = await requestJson<{ result: string }>("/api/chatgpt/responses", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: selectedModel.value,
        messages: recentConversation({ role: "user", content }),
      }),
    });
    messages.value.push({ role: "user", content }, { role: "assistant", content: data.result });
    messageInput.value = "";
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : "メッセージを送信できませんでした。";
  } finally {
    running.value = false;
  }
}

function clearConversation() {
  messages.value = [];
  errorMessage.value = "";
}

onMounted(async () => {
  const callbackStatus = new URLSearchParams(window.location.search).get("chatgpt");
  if (callbackStatus === "plan_usage_disabled")
    statusMessage.value = "プラン利用を許可して再接続してください。";
  if (callbackStatus === "permission_not_granted")
    statusMessage.value = "プラン利用が許可されませんでした。";
  if (callbackStatus === "expired_sign_in")
    statusMessage.value = "認証期限切れ。再接続してください。";
  if (callbackStatus === "sign_in_failed" || callbackStatus === "invalid_callback") {
    errorMessage.value = "認証に失敗しました。再試行してください。";
  }
  if (callbackStatus) window.history.replaceState({}, "", window.location.pathname);

  try {
    await refreshSession();
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : "ローカルの実行環境に接続できません。";
  }
});
</script>

<template>
  <main>
    <h1>bikkuri.blog</h1>

    <section>
      <p v-if="session.connected">{{ session.email ?? "接続済み" }}</p>
      <button v-if="!session.connected" type="button" :disabled="signingOut" @click="signIn">
        Sign in with ChatGPT
      </button>
      <template v-else>
        <button v-if="!session.canRunPrompts" type="button" :disabled="signingOut" @click="signIn">
          再接続
        </button>
        <button type="button" :disabled="running || signingOut" @click="signOut">
          サインアウト
        </button>
      </template>
      <p v-if="statusMessage" role="status" aria-live="polite">{{ statusMessage }}</p>
    </section>
    <OsuSignIn />
    <RouterLink to="/soundtrack">記事の選曲デモ</RouterLink>

    <section>
      <p v-if="session.connected && !session.canRunPrompts">
        プラン利用を許可して再接続してください。
      </p>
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
          <pre>{{ message.content }}</pre>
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

    <p v-if="errorMessage" role="alert">{{ errorMessage }}</p>
  </main>
</template>
