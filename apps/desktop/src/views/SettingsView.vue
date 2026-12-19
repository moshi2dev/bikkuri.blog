<script setup lang="ts">
import ActionBar from "../components/ActionBar.vue";
import ArticleModelSettings from "../components/ArticleModelSettings.vue";
import { ArrowLeft, KeyRound } from "@lucide/vue";
import Button from "primevue/button";
import Card from "primevue/card";
import Divider from "primevue/divider";
import OsuSettings from "../components/OsuSettings.vue";
import RelaySettings from "../components/RelaySettings.vue";
import ConfirmDialog from "primevue/confirmdialog";
import { useConfirm } from "primevue/useconfirm";
import { useId } from "vue";
import AppLayout from "../components/AppLayout.vue";
import AppLink from "../components/AppLink.vue";
import { session } from "../lib/session";
import { isWeb } from "../lib/platform";
import { signIn, signingIn, signOut, signingOut } from "../lib/signIn";
import SignOutButton from "../components/SignOutButton.vue";
import WebSearchButton from "../components/WebSearchButton.vue";
import WalletConnection from "../components/WalletConnection.vue";

const id = useId();
const confirm = useConfirm();
const provider = isWeb ? "びっくりブログ" : "ChatGPT";

function confirmSignOut() {
  confirm.require({
    header: `${provider}からサインアウトしますか？`,
    message: isWeb
      ? "このブラウザでのログインと osu! 連携を解除します。部内アカウントのログインは維持されます。"
      : "びっくりブログでのChatGPTの接続を解除します。",
    defaultFocus: "reject",
    rejectProps: { label: "キャンセル", severity: "secondary" },
    acceptProps: { label: "サインアウト", severity: "danger" },
    accept: signOut,
  });
}
</script>

<template>
  <AppLayout title="設定">
    <template #actions>
      <AppLink to="/" severity="secondary"><ArrowLeft :size="16" />記事一覧に戻る</AppLink>
    </template>
    <div class="stack">
      <Card>
        <template #title>記事生成と質問</template>
        <template #content>
          <ActionBar>
            <WebSearchButton />
            <ArticleModelSettings />
          </ActionBar>
          <small>Web 検索の設定は記事への質問にのみ適用されます。</small>
        </template>
      </Card>
      <Card>
        <template #title>Nostr</template>
        <template #content><RelaySettings /></template>
      </Card>
      <Card>
        <template #title>アカウント</template>
        <template #content>
          <ActionBar>
            <KeyRound v-if="isWeb" :size="18" />
            <img
              v-else
              width="18"
              height="18"
              src="../assets/providers/openai/logo.svg"
              alt="ChatGPT"
            />
            {{ session.email ?? (isWeb ? "部内アカウント" : "ChatGPT") }}
            <SignOutButton
              :provider="provider"
              aria-haspopup="dialog"
              :disabled="signingIn || signingOut"
              @click="confirmSignOut"
            />
            <Button
              v-if="!session.canRunPrompts"
              :disabled="signingIn || signingOut"
              @click="signIn"
              >再接続</Button
            >
          </ActionBar>
          <Divider />
          <OsuSettings />
        </template>
      </Card>
      <Card>
        <template #title>ウォレット</template>
        <template #content><WalletConnection /></template>
      </Card>
    </div>
  </AppLayout>
  <ConfirmDialog :closable="false" dismissable-mask :aria-describedby="id + '-description'">
    <template #message="{ message }"
      ><span :id="id + '-description'">{{ message.message }}</span></template
    >
  </ConfirmDialog>
</template>

<style scoped>
.stack {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
}

.sign-out {
  margin-inline-start: auto;
}
</style>
