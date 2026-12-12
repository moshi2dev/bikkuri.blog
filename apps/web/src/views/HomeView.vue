<script setup lang="ts">
import { ChevronDown, UserRound } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";
import AccountRow from "../auth/AccountRow.vue";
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
const ready = computed(() => Boolean(session.value?.canRunPrompts && osuConnected.value));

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
  <div class="page">
    <header class="masthead">
      <span class="wordmark">bikkuri.blog</span>
      <details
        v-if="local"
        class="account-menu"
        :class="{ 'account-menu--ready': ready }"
        :open="!ready"
      >
        <summary>
          <UserRound :size="17" :stroke-width="1.75" />
          アカウント
          <ChevronDown class="account-chevron" :size="14" :stroke-width="1.75" />
        </summary>
        <div class="accounts">
          <section aria-label="ChatGPTアカウント">
            <ProviderButton
              v-if="!session?.connected"
              provider="chatgpt"
              :disabled="pending"
              @click="signIn"
            />
            <template v-else>
              <AccountRow
                provider="chatgpt"
                :identity="session.email ?? 'ChatGPT'"
                :pending="pending"
                @sign-out="signOut"
              />
              <button
                v-if="!session.canRunPrompts"
                type="button"
                :disabled="pending"
                @click="signIn"
              >
                プラン利用を許可して再接続
              </button>
            </template>
            <p v-if="status" role="status">{{ status }}</p>
          </section>
          <OsuSignIn v-if="session?.canRunPrompts" @session="osuConnected = $event" />
        </div>
      </details>
    </header>
    <main class="workspace">
      <p v-if="error" role="alert">{{ error }}</p>
      <ArticleComposer v-if="ready" />
    </main>
  </div>
</template>

<style scoped>
.masthead {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.75rem;
  padding-block: 0.5rem 0.85rem;
  border-bottom: 1px solid var(--line);
}

.account-menu {
  position: relative;
}

.account-menu summary {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.9rem;
  cursor: pointer;
  list-style: none;
}

.account-menu summary::-webkit-details-marker {
  display: none;
}

.account-menu[open] .account-chevron {
  transform: rotate(180deg);
}

.account-menu--ready summary {
  min-height: 2.5rem;
  padding: 0.35rem 0.85rem;
  border-radius: 999px;
  background: var(--surface-muted);
}

.account-menu--ready summary:hover,
.account-menu--ready[open] summary {
  background: var(--surface-active);
}

.account-menu:not(.account-menu--ready) {
  width: 100%;
}

.accounts {
  display: grid;
  gap: 0.75rem;
  max-width: 26rem;
  padding-block: 0.75rem;
}

.account-menu--ready .accounts {
  position: absolute;
  z-index: 2;
  inset: calc(100% + 0.65rem) 0 auto auto;
  width: min(22rem, calc(100vw - 2rem));
  gap: 0;
  padding: 0.4rem 0.85rem;
  border: 1px solid var(--line);
  border-radius: var(--radius-surface);
  background: var(--surface);
  box-shadow: var(--elevation-popover);
}

.account-menu--ready .accounts > section {
  padding-block: 0.2rem;
}

.account-menu--ready .accounts > section + section {
  border-top: 1px solid var(--line);
}

.workspace {
  width: min(100%, 44rem);
  margin: clamp(1.5rem, 5vw, 3rem) auto;
}
</style>
