<script setup lang="ts">
import Button from "primevue/button";
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import logo from "../assets/providers/osu/logo.png";
import { osu, osuProfile } from "../lib/osu";
import { isWeb } from "../lib/platform";
import ActionBar from "./ActionBar.vue";
import AppLink from "./AppLink.vue";
import ProviderButton from "./ProviderButton.vue";
import SignOutButton from "./SignOutButton.vue";

const pending = ref(false);
const signingIn = ref(false);
const cancelling = ref(false);
const error = ref("");
const route = useRoute();

async function run(operation: () => Promise<unknown>) {
  if (pending.value) return;
  pending.value = true;
  error.value = "";
  try {
    await operation();
  } catch (cause) {
    if (cause !== "OSU_SIGN_IN_CANCELLED")
      error.value = typeof cause === "string" ? cause : "osu!に接続できませんでした。";
  } finally {
    pending.value = false;
  }
}

async function signIn() {
  if (pending.value) return;
  signingIn.value = true;
  try {
    await run(osu.signIn);
  } finally {
    signingIn.value = false;
    cancelling.value = false;
  }
}

async function cancel() {
  if (!signingIn.value || cancelling.value) return;
  cancelling.value = true;
  try {
    await osu.cancelSignIn();
  } catch {
    cancelling.value = false;
    error.value = "osu!の認証をキャンセルできませんでした。";
  }
}

onMounted(() => {
  if (osu.available) void run(osu.getSession);
  if (isWeb && route.query.osu === "failed") error.value = "osu!に接続できませんでした。";
});
onBeforeUnmount(() => void cancel());
</script>

<template>
  <ActionBar v-if="osuProfile">
    <img width="18" height="18" :src="logo" alt="osu!" />
    <AppLink
      :href="`https://osu.ppy.sh/users/${osuProfile.id}`"
      target="_blank"
      rel="noreferrer"
      severity="secondary"
      text
      >{{ osuProfile.username }}</AppLink
    >
    <SignOutButton provider="osu!" :disabled="pending" @click="run(osu.signOut)" />
  </ActionBar>
  <Button
    v-else-if="signingIn && !isWeb"
    label="osu!の認証をキャンセル"
    severity="secondary"
    :loading="cancelling"
    @click="cancel"
  />
  <ProviderButton
    v-else
    name="osu!"
    label="osu!で続ける"
    :logo="logo"
    :loading="pending"
    :disabled="!osu.available || pending"
    @click="signIn"
  />
  <small v-if="isWeb">接続期限が切れたら「osu!で続ける」から再接続してください。</small>
  <p v-if="error" role="alert">{{ error }}</p>
</template>
