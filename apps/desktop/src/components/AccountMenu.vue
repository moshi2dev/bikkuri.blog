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
  <details ref="menu" @keydown.esc="close">
    <summary class="controls pill">
      <UserRound :size="17" :stroke-width="1.75" />
      アカウント
      <ChevronDown :size="14" :stroke-width="1.75" />
    </summary>
    <div class="popup accounts">
      <div class="controls account-row">
        <img src="../assets/providers/openai/logo.svg" alt="" />
        <div>
          <strong>ChatGPT</strong>
          <span v-if="session.email" class="identity" :title="session.email">{{
            session.email
          }}</span>
        </div>
        <AppButton
          :icon="LogOut"
          label="ChatGPTからサインアウト"
          :disabled="running || signingIn || signingOut"
          @click="confirmation?.open()"
        />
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
details {
  font-size: var(--text-small);
  position: relative;
}

details summary {
  gap: var(--space-sm);
  padding: var(--space-xs) var(--space-md);
  cursor: pointer;
  list-style: none;
}

details summary::-webkit-details-marker {
  display: none;
}

details[open] summary svg:last-child {
  transform: rotate(180deg);
}

.accounts {
  display: grid;
  max-height: min(32rem, 70dvh);
  overflow: auto;
  position: absolute;
  z-index: 2;
  inset: calc(100% + 0.65rem) 0 auto auto;
  width: min(19rem, calc(100vw - 2rem));
  gap: var(--space-xs);
  padding: var(--space-sm);
}

.account-row {
  display: grid;
  grid-template-columns: 2.125rem minmax(0, 1fr) auto;
  min-height: 3.35rem;
  padding: var(--space-xs) var(--space-sm);
  border-radius: var(--radius-control);
}

.account-row:focus-within {
  background: var(--surface-muted);
}

img {
  width: 2.125rem;
  padding: var(--space-sm);
  border-radius: 50%;
  background: var(--surface-muted);
}
.identity {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

p {
  margin: var(--space-xs);
}
</style>
