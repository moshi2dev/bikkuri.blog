<script setup lang="ts">
import { onMounted, ref } from "vue";
import { isLocalBrowser } from "../auth/local-browser";
import OsuSignIn from "../auth/OsuSignIn.vue";
import ProviderButton from "../auth/ProviderButton.vue";
import ArticleComposer from "../soundtrack/ArticleComposer.vue";

interface Session {
  connected: boolean;
  email: string | null;
  canRunPrompts: boolean;
}

const session = ref<Session>();
const osuConnected = ref(false);
const pending = ref(false);
const status = ref("");
const error = ref("");
const local = isLocalBrowser();

onMounted(async () => {
  if (!local) return;
  const url = new URL(window.location.href);
  const outcome = url.searchParams.get("chatgpt");
  if (outcome === "plan_usage_disabled" || outcome === "permission_not_granted") {
    status.value = "ChatGPTのプラン利用を許可してください。";
  } else if (outcome === "expired_sign_in") {
    error.value = "ChatGPTの認証期限が切れました。";
  } else if (outcome === "invalid_callback" || outcome === "sign_in_failed") {
    error.value = "ChatGPTの認証に失敗しました。";
  }
  if (outcome) {
    url.searchParams.delete("chatgpt");
    window.history.replaceState(window.history.state, "", url);
  }
  try {
    pending.value = true;
    const response = await fetch("/api/chatgpt/session");
    if (!response.ok) throw new Error();
    session.value = await response.json();
  } catch {
    error.value = "ChatGPTのログイン状態を取得できませんでした。";
  } finally {
    pending.value = false;
  }
});

async function signIn() {
  pending.value = true;
  error.value = "";
  status.value = "";
  try {
    const response = await fetch("/api/chatgpt/sign-in", { method: "POST" });
    if (!response.ok) throw new Error();
    const data: unknown = await response.json();
    if (
      typeof data !== "object" ||
      data === null ||
      !("authorizationUrl" in data) ||
      typeof data.authorizationUrl !== "string"
    )
      throw new Error();
    window.location.assign(data.authorizationUrl);
  } catch {
    pending.value = false;
    error.value = "ChatGPTのログインを開始できませんでした。";
  }
}

async function signOut() {
  pending.value = true;
  error.value = "";
  try {
    const response = await fetch("/api/chatgpt/sign-out", { method: "POST" });
    if (!response.ok) throw new Error();
    const data: unknown = await response.json();
    session.value = undefined;
    osuConnected.value = false;
    status.value =
      typeof data === "object" &&
      data !== null &&
      "remoteRevocationConfirmed" in data &&
      data.remoteRevocationConfirmed === true
        ? "ChatGPTからサインアウトしました。"
        : "端末からサインアウトしました。OpenAI側の失効は確認できませんでした。";
  } catch {
    error.value = "ChatGPTからサインアウトできませんでした。";
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <main class="page home">
    <header class="masthead"><span class="wordmark">bikkuri.blog</span></header>
    <div class="workspace" :class="{ 'workspace--ready': session?.canRunPrompts && osuConnected }">
      <h1>{{ session?.canRunPrompts && osuConnected ? "記事を生成" : "アカウント" }}</h1>
      <section v-if="local" class="accounts" aria-label="アカウント">
        <section aria-label="ChatGPTアカウント">
          <ProviderButton
            v-if="!session?.connected"
            provider="chatgpt"
            :disabled="pending"
            @click="signIn"
          />
          <div v-else class="controls">
            <span>{{ session.email ?? "ChatGPTに接続済み" }}</span>
            <button v-if="!session.canRunPrompts" type="button" :disabled="pending" @click="signIn">
              プラン利用を許可して再接続
            </button>
            <button type="button" :disabled="pending" @click="signOut">サインアウト</button>
          </div>
          <p v-if="status" role="status">{{ status }}</p>
        </section>
        <OsuSignIn v-if="session?.canRunPrompts" @session="osuConnected = $event" />
      </section>
      <p v-if="error" role="alert">{{ error }}</p>
      <ArticleComposer v-if="session?.canRunPrompts && osuConnected" />
    </div>
  </main>
</template>

<style scoped>
.home {
  display: grid;
  grid-template-rows: auto 1fr;
  min-height: 100svh;
}

.workspace {
  place-self: center;
  width: min(100%, 44rem);
  padding: 1.75rem 0 clamp(3rem, 10svh, 6rem);
  text-align: center;
}

.workspace--ready {
  place-self: start center;
}

.accounts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
  gap: 0.75rem;
  margin: 1.25rem 0;
  text-align: start;
}
</style>
