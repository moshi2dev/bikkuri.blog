<script setup lang="ts">
import ActionBar from "./ActionBar.vue";
import { ChevronDown, LogOut, UserRound } from "@lucide/vue";
import Button from "primevue/button";
import Popover from "primevue/popover";
import ConfirmDialog from "primevue/confirmdialog";
import { useConfirm } from "primevue/useconfirm";
import { onDeactivated, useId, useTemplateRef } from "vue";
import { runningPrompt, session } from "../lib/session";
import { signIn, signingIn, signOut, signingOut, statusMessage } from "../lib/signIn";
import IconButton from "./IconButton.vue";
import WalletConnection from "./WalletConnection.vue";

const id = useId();
const menu = useTemplateRef<InstanceType<typeof Popover>>("menu");
const confirm = useConfirm();

onDeactivated(() => menu.value?.hide());

function confirmSignOut() {
  menu.value?.hide();
  confirm.require({
    header: "ChatGPTからサインアウトしますか？",
    message: "びっくりブログでのChatGPTの接続を解除します。",
    defaultFocus: "reject",
    rejectProps: { label: "キャンセル", severity: "secondary" },
    acceptProps: { label: "サインアウト", severity: "danger" },
    accept: signOut,
  });
}
</script>

<template>
  <Button severity="secondary" rounded @click="menu?.toggle($event)">
    <UserRound :size="18" /> アカウント <ChevronDown :size="18" />
  </Button>
  <Popover ref="menu" aria-label="アカウント">
    <ActionBar aria-label="ChatGPT">
      <img width="18" height="18" src="../assets/providers/openai/logo.svg" alt="ChatGPT" />
      {{ session.email ?? "ChatGPT" }}
      <IconButton
        :icon="LogOut"
        label="ChatGPTからサインアウト"
        aria-haspopup="dialog"
        :disabled="runningPrompt || signingIn || signingOut"
        @click="confirmSignOut"
      />
      <Button v-if="!session.canRunPrompts" :disabled="signingIn || signingOut" @click="signIn"
        >再接続</Button
      >
    </ActionBar>
    <p v-if="statusMessage" role="status">{{ statusMessage }}</p>
    <WalletConnection />
  </Popover>
  <ConfirmDialog :closable="false" dismissable-mask :aria-describedby="id + '-description'">
    <template #message="{ message }"
      ><span :id="id + '-description'">{{ message.message }}</span></template
    >
  </ConfirmDialog>
</template>
