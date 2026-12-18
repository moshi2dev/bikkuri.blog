<script setup lang="ts">
import { onMounted, ref } from "vue";
import logo from "../assets/providers/osu/logo.png";
import { osu, osuProfile } from "../lib/osu";
import ActionBar from "./ActionBar.vue";
import AppLink from "./AppLink.vue";
import ProviderButton from "./ProviderButton.vue";
import SignOutButton from "./SignOutButton.vue";

const pending = ref(false);
const error = ref("");

async function run(operation: () => Promise<unknown>) {
  if (pending.value) return;
  pending.value = true;
  error.value = "";
  try {
    await operation();
  } catch (cause) {
    error.value = typeof cause === "string" ? cause : "osu!に接続できませんでした。";
  } finally {
    pending.value = false;
  }
}

onMounted(() => {
  if (osu.available) void run(osu.getSession);
});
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
  <ProviderButton
    v-else
    name="osu!"
    label="osu!で続ける"
    :logo="logo"
    :loading="pending"
    :disabled="!osu.available || pending"
    @click="run(osu.signIn)"
  />
  <p v-if="error" role="alert">{{ error }}</p>
</template>
