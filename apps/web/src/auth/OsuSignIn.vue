<script setup lang="ts">
import { onMounted, ref } from "vue";
import AccountRow from "./AccountRow.vue";
import { isLocalBrowser } from "./local-browser";
import { isOsuProfile, type OsuProfile } from "./osu-profile";
import ProviderButton from "./ProviderButton.vue";

const profile = ref<OsuProfile | null>(null);
const emit = defineEmits<{ session: [connected: boolean] }>();
const available = ref(isLocalBrowser());
const pending = ref(true);
const error = ref("");
const endpoint = "/api/auth/osu";

onMounted(async () => {
  const url = new URL(window.location.href);
  const result = url.searchParams.get("osu");
  if (result) {
    error.value =
      result === "denied" ? "osu!での認可をキャンセルしました。" : "osu!の認証に失敗しました。";
    url.searchParams.delete("osu");
    window.history.replaceState(window.history.state, "", url);
  }
  try {
    const response = await fetch(`${endpoint}/session`);
    if (response.status === 403 && !available.value) return;
    if (!response.ok) throw new Error();
    const data: unknown = await response.json();
    if (typeof data !== "object" || data === null || !("profile" in data)) throw new Error();
    if ("available" in data && data.available === true) available.value = true;
    if (isOsuProfile(data.profile)) {
      profile.value = data.profile;
      emit("session", true);
    }
  } catch {
    error.value = "osu!のログイン状態を取得できませんでした。";
  } finally {
    pending.value = false;
  }
});

async function signIn() {
  pending.value = true;
  error.value = "";
  try {
    const response = await fetch(`${endpoint}/sign-in`, { method: "POST" });
    if (response.status === 401) {
      error.value = "先にChatGPTにログインして、プラン利用を許可してください。";
      return;
    }
    if (response.status === 503) {
      error.value = "osu!のOAuthアプリが設定されていません。";
      return;
    }
    if (!response.ok) throw new Error();
    const data: unknown = await response.json();
    if (
      typeof data !== "object" ||
      data === null ||
      !("authorizationUrl" in data) ||
      typeof data.authorizationUrl !== "string"
    ) {
      throw new Error();
    }
    window.location.assign(data.authorizationUrl);
  } catch {
    error.value = "osu!のログインを開始できませんでした。";
  } finally {
    pending.value = false;
  }
}

async function signOut() {
  pending.value = true;
  error.value = "";
  try {
    const response = await fetch(`${endpoint}/sign-out`, { method: "POST" });
    if (!response.ok) throw new Error();
    profile.value = null;
    emit("session", false);
  } catch {
    error.value = "osu!からサインアウトできませんでした。";
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <section v-if="available" aria-label="osu!アカウント">
    <AccountRow
      v-if="profile"
      provider="osu"
      :identity="profile.username"
      :url="`https://osu.ppy.sh/users/${profile.id}`"
      :pending="pending"
      @sign-out="signOut"
    />
    <ProviderButton v-else provider="osu" :disabled="pending" @click="signIn" />
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
