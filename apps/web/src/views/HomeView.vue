<script setup lang="ts">
import { ChevronDown, UserRound } from "@lucide/vue";
import { computed, ref, watch } from "vue";
import ArticleComposer from "../soundtrack/ArticleComposer.vue";
import AccountRow from "../auth/AccountRow.vue";
import { useChatGptSession } from "../auth/use-chatgpt-session";
import OsuSignIn from "../auth/OsuSignIn.vue";
import ProviderButton from "../auth/ProviderButton.vue";
const { session, local, pending, status, error, signIn, signOut } = useChatGptSession();
const osuConnected = ref(false);
const ready = computed(() => Boolean(session.value?.canRunPrompts && osuConnected.value));
watch(session, () => {
  osuConnected.value = false;
});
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
  width: min(19rem, calc(100vw - 2rem));
  gap: 0.25rem;
  padding: 0.45rem;
  border: 1px solid var(--line);
  border-radius: var(--radius-surface);
  background: var(--surface);
  box-shadow: var(--elevation-popover);
}

.workspace {
  width: min(100%, 44rem);
  margin: clamp(1.5rem, 5vw, 3rem) auto;
}
</style>
