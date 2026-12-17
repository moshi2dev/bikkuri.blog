<script setup lang="ts">
import { ChevronDown, LogOut, UserRound } from "@lucide/vue";
import Button from "primevue/button";
import Popover from "primevue/popover";
import ConfirmDialog from "primevue/confirmdialog";
import { useConfirm } from "primevue/useconfirm";
import { useId, useTemplateRef } from "vue";
import { session } from "../lib/session";
import { signIn, signingIn, signOut, signingOut, statusMessage } from "../lib/signIn";
import BikkuriBangButton from "./BikkuriBangButton.vue";
import IconButton from "./IconButton.vue";

defineProps<{ running: boolean }>();
const id = useId();
const menu = useTemplateRef<InstanceType<typeof Popover>>("menu");
const confirm = useConfirm();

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
    <UserRound /> アカウント <ChevronDown />
  </Button>
  <Popover ref="menu" class="max-w-full" aria-label="アカウント">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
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
  </Popover>
  <ConfirmDialog
    class="max-w-full"
    :closable="false"
    dismissable-mask
    :aria-describedby="id + '-description'"
  >
    <template #message="{ message }"
      ><span :id="id + '-description'">{{ message.message }}</span></template
    >
  </ConfirmDialog>
</template>
