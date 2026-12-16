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
  <details class="menu" ref="menu" @keydown.esc="close">
    <summary class="controls pill">
      <UserRound />
      アカウント
      <ChevronDown />
    </summary>
    <div class="popup menu-content">
      <div class="controls menu-row">
        <img src="../assets/providers/openai/logo.svg" alt="" />
        <div>
          <strong>ChatGPT</strong>
          <span v-if="session.email" class="truncate" :title="session.email">{{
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
