<script setup lang="ts">
import { ChevronDown, LogOut, UserRound } from "@lucide/vue";
import { useTemplateRef } from "vue";
import { session } from "../lib/session";
import { signIn, signingIn, signOut, signingOut, statusMessage } from "../lib/signIn";
import AppButton from "./AppButton.vue";
import BikkuriBangButton from "./BikkuriBangButton.vue";
import SignOutDialog from "./SignOutDialog.vue";

defineProps<{ running: boolean }>();
const confirmation = useTemplateRef<InstanceType<typeof SignOutDialog>>("confirmation");
const menu = useTemplateRef<HTMLDetailsElement>("menu");
function close() {
  if (!menu.value?.open) return;
  menu.value.open = false;
  menu.value.querySelector("summary")?.focus();
}
</script>

<template>
  <details ref="menu" class="account-menu" @keydown.esc="close">
    <summary>
      <UserRound :size="17" :stroke-width="1.75" />
      アカウント
      <ChevronDown class="account-chevron" :size="14" :stroke-width="1.75" />
    </summary>
    <div class="accounts">
      <div class="account-row">
        <span class="account-mark"
          ><img src="../assets/openai-blossom.svg" alt="" width="20" height="20"
        /></span>
        <div>
          <strong>ChatGPT</strong>
          <span v-if="session.email" class="identity" :title="session.email">{{
            session.email
          }}</span>
        </div>
        <AppButton
          variant="icon"
          aria-label="ChatGPTからサインアウト"
          title="サインアウト"
          :disabled="running || signingIn || signingOut"
          @click="confirmation?.open()"
        >
          <LogOut :size="17" :stroke-width="1.75" />
        </AppButton>
      </div>
      <AppButton v-if="!session.canRunPrompts" :disabled="signingIn || signingOut" @click="signIn"
        >再接続</AppButton
      >
      <p v-if="statusMessage" role="status">{{ statusMessage }}</p>
      <BikkuriBangButton />
    </div>
  </details>
  <SignOutDialog ref="confirmation" name="ChatGPT" @confirm="signOut" />
</template>

<style scoped>
.account-menu {
  position: relative;
}

.account-menu summary {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.9rem;
  min-height: 2.5rem;
  padding: 0.35rem 0.85rem;
  border-radius: 999px;
  background: var(--surface-muted);
  cursor: pointer;
  list-style: none;
}

.account-menu summary::-webkit-details-marker {
  display: none;
}

.account-menu[open] .account-chevron {
  transform: rotate(180deg);
}

.account-menu summary:hover,
.account-menu[open] summary {
  background: var(--surface-active);
}

.accounts {
  display: grid;
  max-height: min(32rem, 70dvh);
  overflow: auto;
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

.account-row {
  display: grid;
  grid-template-columns: 2.125rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.75rem;
  min-height: 3.35rem;
  padding: 0.25rem 0.4rem;
  border-radius: 0.75rem;
}

.account-row:focus-within {
  background: var(--surface-muted);
}

.account-mark {
  display: grid;
  place-items: center;
  width: 2.125rem;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--surface-muted);
}

.identity {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.825rem;
  line-height: 1.45;
}

strong {
  display: block;
  font-size: 0.875rem;
  font-weight: 640;
  line-height: 1.4;
}

p {
  margin: 0.25rem;
  font-size: 0.875rem;
  color: var(--ink-muted);
}
</style>
