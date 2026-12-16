<script setup lang="ts">
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { onMounted, onUnmounted, ref, useTemplateRef } from "vue";
import SignOutDialog from "./SignOutDialog.vue";

type Profile = { id: number; username: string; avatarUrl: string | null };
type Session = { available: boolean; profile: Profile | null };
const session = ref<Session>({ available: false, profile: null });
const clientId = ref("");
const clientSecret = ref("");
const pending = ref(false);
const error = ref("");
const status = ref("");
let unlisten: UnlistenFn | undefined;
const signOutDialog = useTemplateRef<InstanceType<typeof SignOutDialog>>("signOutDialog");

async function refresh() {
  session.value = await invoke<Session>("get_osu_session");
}
async function saveConfig() {
  if (pending.value) return;
  pending.value = true;
  error.value = "";
  status.value = "";
  try {
    await invoke("set_osu_oauth_config", {
      clientId: clientId.value,
      clientSecret: clientSecret.value,
    });
    clientSecret.value = "";
    await refresh();
    status.value = "osu! アプリの設定を保存しました。";
  } catch {
    error.value = "Client ID と Client Secret を確認してください。";
  } finally {
    pending.value = false;
  }
}
async function signIn() {
  if (pending.value) return;
  pending.value = true;
  error.value = "";
  status.value = "osu! の認証ページを開いています。";
  try {
    await openUrl(await invoke<string>("begin_osu_sign_in"));
  } catch {
    status.value = "";
    error.value = "osu! のサインインを開始できませんでした。";
  } finally {
    pending.value = false;
  }
}
async function signOut() {
  if (pending.value) return;
  pending.value = true;
  error.value = "";
  try {
    await invoke("sign_out_osu");
    await refresh();
    status.value = "osu! からサインアウトしました。";
  } catch {
    error.value = "osu! からサインアウトできませんでした。";
  } finally {
    pending.value = false;
  }
}
onMounted(async () => {
  unlisten = await listen<{ status: string }>("osu-auth-result", async ({ payload }) => {
    if (payload.status === "connected") {
      await refresh();
      status.value = "osu! に接続しました。";
    } else error.value = "osu! の認証に失敗しました。もう一度お試しください。";
  });
  try {
    await refresh();
  } catch {
    error.value = "osu! の接続状態を取得できませんでした。";
  }
});
onUnmounted(() => unlisten?.());
</script>
<template>
  <section class="osu-settings" aria-label="osu! アカウント">
    <h2>osu!</h2>
    <p v-if="session.profile" class="profile">
      <img
        v-if="session.profile.avatarUrl"
        :src="session.profile.avatarUrl"
        alt=""
        width="36"
        height="36"
        referrerpolicy="no-referrer"
      />
      <a
        :href="`https://osu.ppy.sh/users/${session.profile.id}`"
        target="_blank"
        rel="noreferrer"
        >{{ session.profile.username }}</a
      >
      <button type="button" :disabled="pending" @click="signOutDialog?.open()">サインアウト</button>
    </p>
    <template v-else-if="session.available">
      <p>選曲には osu! のアカウント接続が必要です。</p>
      <button class="primary" type="button" :disabled="pending" @click="signIn">osu! に接続</button>
    </template>
    <form v-else class="config" @submit.prevent="saveConfig">
      <p>
        osu! OAuth アプリの Client ID と Client Secret を入力してください。認証コールバック URL は
        <code>http://localhost:5180/auth/osu/callback</code> です。
      </p>
      <label for="osu-client-id">Client ID</label>
      <input
        id="osu-client-id"
        v-model="clientId"
        autocomplete="off"
        inputmode="numeric"
        required
        maxlength="32"
      />
      <label for="osu-client-secret">Client Secret</label>
      <input
        id="osu-client-secret"
        v-model="clientSecret"
        type="password"
        autocomplete="new-password"
        required
        maxlength="512"
      />
      <button class="primary" type="submit" :disabled="pending">
        {{ pending ? "保存中…" : "安全に保存" }}
      </button>
    </form>
    <p v-if="status" role="status">{{ status }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <SignOutDialog ref="signOutDialog" name="osu!" @confirm="signOut" />
  </section>
</template>
<style scoped>
.osu-settings {
  display: grid;
  gap: 0.5rem;
  padding-block: 0.75rem;
}
h2 {
  margin: 0;
  font-size: 1rem;
}
.config {
  display: grid;
  gap: 0.5rem;
}
.config p {
  margin: 0 0 0.35rem;
  color: var(--ink-muted);
  font-size: 0.875rem;
}
.profile {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  margin: 0;
}
.profile img {
  border-radius: 50%;
  object-fit: cover;
}
.profile button {
  margin-inline-start: auto;
}
</style>
