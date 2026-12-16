<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef } from "vue";
import BikkuriBangButton from "../components/BikkuriBangButton.vue";
import SignOutDialog from "../components/accounts/SignOutDialog.vue";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import { openUrl } from "@tauri-apps/plugin-opener";
import { messageSegments, type Citation } from "../lib/citations";
import { recentConversation, type Message } from "../lib/conversation";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import OsuSettings from "../components/accounts/OsuSettings.vue";
import { RouterLink } from "vue-router";

type Session = {
  connected: boolean;
  email: string | null;
  canRunPrompts: boolean;
};

type Model = {
  slug: string;
  displayName: string;
};

const session = ref<Session>({ connected: false, email: null, canRunPrompts: false });
const avatarUrl = ref<string | null>(null);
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
const signOutDialog = useTemplateRef<InstanceType<typeof SignOutDialog>>("signOutDialog");

async function invokeCommand<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw new Error(typeof error === "string" ? error : ERROR_CODES.REQUEST_FAILED);
  }
}

async function refreshSession() {
  session.value = await invokeCommand<Session>("get_session");
  avatarUrl.value = session.value.connected
    ? await invokeCommand<string | null>("get_chatgpt_avatar").catch(() => null)
    : null;
  if (session.value.canRunPrompts) await refreshModels();
}

async function refreshModels() {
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

async function signIn() {
  if (signingIn.value) return;
  signingIn.value = true;
  statusMessage.value = "ChatGPT の認証ページを開いています。";
  errorMessage.value = "";
  try {
    const authorizationUrl = await invokeCommand<string>("begin_sign_in");
    if (isTauri()) await openUrl(authorizationUrl);
    statusMessage.value = "ブラウザーで ChatGPT にサインインしてください。";
  } catch (error) {
    statusMessage.value = "";
    errorMessage.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  } finally {
    signingIn.value = false;
  }
}

function showCallbackFailure(status: string) {
  if (status === "plan_usage_disabled")
    statusMessage.value = "プラン利用を許可して再接続してください。";
  if (status === "permission_not_granted")
    statusMessage.value = "プラン利用が許可されませんでした。";
  if (status === "expired_sign_in") statusMessage.value = "認証期限切れ。再接続してください。";
  if (status === "sign_in_failed" || status === "invalid_callback") {
    errorMessage.value = "認証に失敗しました。再試行してください。";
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
  showCallbackFailure(callbackStatus);
}

async function signOut() {
  if (running.value || signingOut.value) return;
  signingOut.value = true;
  errorMessage.value = "";
  try {
    const result = await invokeCommand<{ remoteRevocationConfirmed: boolean }>("sign_out");
    session.value = { connected: false, email: null, canRunPrompts: false };
    avatarUrl.value = null;
    models.value = [];
    selectedModel.value = "";
    messages.value = [];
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

onMounted(async () => {
  if (isTauri()) {
    removeDeepLinkListener.value = await onOpenUrl((urls) => {
      void handleDesktopCallback(urls).catch((error) => {
        errorMessage.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
      });
    });
    const currentUrls = await getCurrent();
    if (currentUrls) await handleDesktopCallback(currentUrls);
  }

  const callbackStatus = new URLSearchParams(window.location.search).get("chatgpt");
  if (callbackStatus) showCallbackFailure(callbackStatus);
  if (callbackStatus) window.history.replaceState({}, "", window.location.pathname);

  try {
    await refreshSession();
  } catch (error) {
    errorMessage.value = getErrorMessage(error, ERROR_CODES.REQUEST_FAILED);
  }
});

onUnmounted(() => removeDeepLinkListener.value?.());
</script>

<template>
  <main class="page home-page">
    <header class="home-header">
      <div>
        <h1>bikkuri.blog</h1>
        <p>Nostr の記事に、音楽とびっくりバンを。</p>
      </div>
      <RouterLink class="primary" to="/article">記事を生成</RouterLink>
    </header>
    <BikkuriBangButton class="tip-card" />

    <section class="account-card" aria-label="アカウント設定">
      <p v-if="session.connected" class="account-identity">
        <img
          v-if="avatarUrl"
          :src="avatarUrl"
          alt=""
          width="36"
          height="36"
          referrerpolicy="no-referrer"
          @error="avatarUrl = null"
        />
        {{ session.email ?? "接続済み" }}
      </p>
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
        <button
          type="button"
          :disabled="running || signingIn || signingOut"
          @click="signOutDialog?.open()"
        >
          サインアウト
        </button>
      </template>
      <p v-if="statusMessage" role="status" aria-live="polite">{{ statusMessage }}</p>
      <OsuSettings />
    </section>

    <section class="chat-card" aria-label="ChatGPT チャット">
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

    <p v-if="errorMessage" class="home-error" role="alert">{{ errorMessage }}</p>
    <SignOutDialog ref="signOutDialog" name="ChatGPT" @confirm="signOut" />
  </main>
</template>

<style scoped>
.account-identity {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}
.account-identity img {
  border-radius: 50%;
  object-fit: cover;
}
</style>
