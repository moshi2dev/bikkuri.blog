<script setup lang="ts">
import { ChevronDown, LogOut, UserRound } from "@lucide/vue";
import Button from "primevue/button";
import Card from "primevue/card";
import ConfirmDialog from "primevue/confirmdialog";
import { useConfirm } from "primevue/useconfirm";
import { useId, useTemplateRef } from "vue";
import { session } from "../lib/session";
import { signIn, signingIn, signOut, signingOut, statusMessage } from "../lib/signIn";
import BikkuriBangButton from "./BikkuriBangButton.vue";
import IconButton from "./IconButton.vue";

defineProps<{ running: boolean }>();
const id = useId();
const menu = useTemplateRef<HTMLElement>("menu");
const confirm = useConfirm();

function confirmSignOut() {
  menu.value?.hidePopover();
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
  <Button severity="secondary" rounded :popovertarget="id">
    <UserRound /> アカウント <ChevronDown />
  </Button>
  <div ref="menu" :id="id" popover="auto" role="group" aria-label="アカウント">
    <Card>
      <template #content>
        <div class="controls">
          <img src="../assets/providers/openai/logo.svg" alt="ChatGPT" />
          {{ session.email ?? "ChatGPT" }}
          <IconButton
            :icon="LogOut"
            label="ChatGPTからサインアウト"
            aria-haspopup="dialog"
            :disabled="running || signingIn || signingOut"
            @click="confirmSignOut"
          />
          <Button v-if="!session.canRunPrompts" :disabled="signingIn || signingOut" @click="signIn"
            >再接続</Button
          >
        </div>
        <p v-if="statusMessage" role="status">{{ statusMessage }}</p>
        <BikkuriBangButton />
      </template>
    </Card>
  </div>
  <ConfirmDialog :closable="false" dismissable-mask :aria-describedby="id + '-description'">
    <template #message="{ message }"
      ><span :id="id + '-description'">{{ message.message }}</span></template
    >
  </ConfirmDialog>
</template>
