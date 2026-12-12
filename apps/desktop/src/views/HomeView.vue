<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import { openUrl } from "@tauri-apps/plugin-opener";
import { messageSegments, type Citation } from "../lib/citations";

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
  citations?: Citation[];
};

const session = ref<Session>({ connected: false, email: null, canRunPrompts: false });
const models = ref<Model[]>([]);
const selectedModel = ref("");
const messageInput = ref("");
const messages = ref<Message[]>([]);
const webSearch = ref(true);
const statusMessage = ref("");
const errorMessage = ref("");
const loadingModels = ref(false);
const running = ref(false);
const signingIn = ref(false);
const signingOut = ref(false);
const removeDeepLinkListener = ref<(() => void) | null>(null);
const apiBaseUrl = ref("");

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl.value}${url}`, init);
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
  if (signingIn.value) return;
  signingIn.value = true;
  statusMessage.value = "ChatGPT の認証ページを開いています。";
  errorMessage.value = "";
  try {
    const data = await requestJson<{ authorizationUrl: string }>("/api/chatgpt/sign-in", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ returnToDesktop: isTauri() }),
    });
    if (!isTauri()) {
      window.location.assign(data.authorizationUrl);
      return;
    }
    await openUrl(data.authorizationUrl);
    statusMessage.value = "ブラウザーで ChatGPT にサインインしてください。";
  } catch (error) {
    statusMessage.value = "";
    errorMessage.value =
      error instanceof Error ? error.message : "ChatGPT に接続できませんでした。";
  } finally {
    signingIn.value = false;
  }
}

async function handleDesktopCallback(urls: string[]) {
  const callbackStatus = urls
    .map((value) => new URL(value))
    .find(
      (url) =>
        url.protocol === "bikkuri:" && url.hostname === "auth" && url.pathname === "/callback",
    )
    ?.searchParams.get("chatgpt");
  if (
    !callbackStatus ||
    ![
      "connected",
      "plan_usage_disabled",
      "permission_not_granted",
      "expired_sign_in",
      "sign_in_failed",
      "invalid_callback",
    ].includes(callbackStatus)
  ) {
    return;
  }

  if (callbackStatus === "connected") {
    await refreshSession();
    statusMessage.value = session.value.connected
      ? "ChatGPT に接続しました。"
      : "認証状態を確認できませんでした。もう一度お試しください。";
    return;
  }
  if (callbackStatus === "plan_usage_disabled")
    statusMessage.value = "プラン利用を許可して再接続してください。";
  if (callbackStatus === "permission_not_granted")
    statusMessage.value = "プラン利用が許可されませんでした。";
  if (callbackStatus === "expired_sign_in")
    statusMessage.value = "認証期限切れ。再接続してください。";
  if (callbackStatus === "sign_in_failed" || callbackStatus === "invalid_callback") {
    errorMessage.value = "認証に失敗しました。再試行してください。";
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
  const recentTurns = messages.value.reduceRight(
    (state, assistantMessage, index, history) => {
      if (index % 2 === 0 || state.stopped) return state;
      const userMessage = history[index - 1];
      const turnCharacters = userMessage.content.length + assistantMessage.content.length;
      if (state.turns.length >= 38 || state.totalCharacters + turnCharacters > 48_000) {
        return { ...state, stopped: true };
      }
      return {
        turns: [userMessage, assistantMessage, ...state.turns],
        totalCharacters: state.totalCharacters + turnCharacters,
        stopped: false,
      };
    },
    { turns: [] as Message[], totalCharacters: nextMessage.content.length, stopped: false },
  );

  return [...recentTurns.turns, nextMessage];
}

async function sendMessage() {
  const content = messageInput.value.trim();
  if (!content || !selectedModel.value || running.value) return;
  running.value = true;
  errorMessage.value = "";
  try {
    const data = await requestJson<{ result: { text: string; citations: Citation[] } }>(
      "/api/chatgpt/responses",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: selectedModel.value,
          webSearch: webSearch.value,
          messages: recentConversation({ role: "user", content }),
        }),
      },
    );
    messages.value.push(
      { role: "user", content },
      { role: "assistant", content: data.result.text, citations: data.result.citations },
    );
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
  if (isTauri() && !import.meta.env.DEV) {
    apiBaseUrl.value = `http://127.0.0.1:${await invoke<number>("api_port")}`;
  }

  if (isTauri()) {
    removeDeepLinkListener.value = await onOpenUrl((urls) => {
      void handleDesktopCallback(urls).catch((error) => {
        errorMessage.value = error instanceof Error ? error.message : "認証状態を取得できません。";
      });
    });
    const currentUrls = await getCurrent();
    if (currentUrls) await handleDesktopCallback(currentUrls);
  }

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

onUnmounted(() => removeDeepLinkListener.value?.());
</script>

<template>
  <main>
    <h1>bikkuri.blog</h1>

    <section>
      <p v-if="session.connected">{{ session.email ?? "接続済み" }}</p>
      <button
        v-if="!session.connected"
        type="button"
        :disabled="signingIn || signingOut"
        @click="signIn"
      >
        サインイン
      </button>
      <template v-else>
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
      </template>
      <p v-if="statusMessage" role="status" aria-live="polite">{{ statusMessage }}</p>
    </section>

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

    <p v-if="errorMessage" role="alert">{{ errorMessage }}</p>
  </main>
</template>
