<script setup lang="ts">
import { ChevronDown, LogOut, UserRound } from "@lucide/vue";
import Button from "primevue/button";
import Popover from "primevue/popover";
import { ref, useId, useTemplateRef } from "vue";
import { session } from "../lib/session";
import { signIn, signingIn, signOut, signingOut, statusMessage } from "../lib/signIn";
import { useWallet } from "../lib/useWallet";
import BikkuriBangButton from "./BikkuriBangButton.vue";
import IconButton from "./IconButton.vue";
import SignOutDialog from "./SignOutDialog.vue";

defineProps<{ running: boolean }>();
const wallet = useWallet();
const id = useId();
const menu = useTemplateRef<InstanceType<typeof Popover>>("menu");
const expanded = ref(false);
const confirming = ref(false);
</script>

<template>
  <Button
    severity="secondary"
    rounded
    aria-haspopup="dialog"
    :aria-expanded="expanded"
    :aria-controls="expanded ? id : undefined"
    @click="menu?.toggle($event)"
  >
    <UserRound /> アカウント <ChevronDown />
  </Button>
  <Popover
    ref="menu"
    :id="id"
    aria-label="アカウント"
    @show="expanded = true"
    @hide="expanded = false"
  >
    <div class="controls menu-row" tabindex="-1" autofocus>
      <img src="../assets/providers/openai/logo.svg" alt="" />
      <div>
        <strong>ChatGPT</strong>
        <span v-if="session.email" class="truncate" :title="session.email">{{
          session.email
        }}</span>
      </div>
      <IconButton
        :icon="LogOut"
        label="ChatGPTからサインアウト"
        aria-haspopup="dialog"
        :disabled="running || signingIn || signingOut"
        @click="confirming = true"
      />
    </div>
    <Button
      v-if="!session.canRunPrompts"
      severity="secondary"
      outlined
      :disabled="signingIn || signingOut"
      @click="signIn"
      >再接続</Button
    >
    <p v-if="statusMessage" role="status">{{ statusMessage }}</p>
    <BikkuriBangButton :wallet="wallet" />
  </Popover>
  <SignOutDialog v-model:visible="confirming" name="ChatGPT" @confirm="signOut" />
</template>
