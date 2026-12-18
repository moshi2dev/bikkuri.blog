<script setup lang="ts">
import ActionBar from "./ActionBar.vue";
import AppLink from "./AppLink.vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import { onMounted, ref } from "vue";
import logo from "../assets/providers/osu/logo.png";
import { osu } from "../lib/osu";
import SignOutButton from "./SignOutButton.vue";
import ProviderButton from "./ProviderButton.vue";

const session = ref<Awaited<ReturnType<typeof osu.getSession>>>({
  available: false,
  profile: null,
});
const pending = ref(false);
const error = ref("");
const configuring = ref(false);
const clientId = ref("");
const clientSecret = ref("");

async function run(operation: () => Promise<void>) {
  if (pending.value) return;
  pending.value = true;
  error.value = "";
  try {
    await operation();
  } catch (cause) {
    error.value = typeof cause === "string" ? cause : "osu! に接続できませんでした。";
  } finally {
    pending.value = false;
  }
}

onMounted(() => {
  if (osu.available)
    void run(async () => {
      session.value = await osu.getSession();
    });
});

function signIn() {
  if (!session.value.available && !configuring.value) {
    configuring.value = true;
    return;
  }
  const config = configuring.value
    ? { client_id: clientId.value, client_secret: clientSecret.value }
    : undefined;
  configuring.value = false;
  clientSecret.value = "";
  void run(async () => {
    const profile = await osu.signIn(config);
    session.value = { available: true, profile };
  });
}

function signOut() {
  void run(async () => {
    await osu.signOut();
    session.value.profile = null;
  });
}
</script>

<template>
  <ActionBar v-if="session.profile">
    <img width="18" height="18" :src="logo" alt="osu!" />
    <AppLink
      :href="`https://osu.ppy.sh/users/${session.profile.id}`"
      target="_blank"
      rel="noreferrer"
      severity="secondary"
      text
      >{{ session.profile.username }}</AppLink
    >
    <SignOutButton provider="osu!" :disabled="pending" @click="signOut" />
  </ActionBar>
  <template v-else>
    <ProviderButton
      name="osu!"
      :logo="logo"
      :disabled="!osu.available || pending"
      @click="signIn"
    />
    <Button v-if="session.available" text :disabled="pending" @click="configuring = true"
      >osu! の認証設定を変更</Button
    >
  </template>
  <p v-if="pending" role="status">osu! に接続中…</p>
  <p v-if="error" role="alert">{{ error }}</p>
  <Dialog
    v-model:visible="configuring"
    modal
    header="osu! の認証設定"
    :draggable="false"
    @hide="clientSecret = ''"
  >
    <form @submit.prevent="signIn">
      <label
        >コールバック URL<InputText fluid readonly value="http://localhost:5180/auth/osu/callback"
      /></label>
      <label
        >Client ID<InputText
          fluid
          v-model.trim="clientId"
          inputmode="numeric"
          pattern="[0-9]+"
          maxlength="32"
          required
      /></label>
      <label
        >Client Secret<InputText
          fluid
          v-model="clientSecret"
          type="password"
          autocomplete="new-password"
          maxlength="512"
          required
      /></label>
      <Button type="submit">保存して認証する</Button>
    </form>
  </Dialog>
</template>

<style scoped>
form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
}

.sign-out {
  margin-inline-start: auto;
}
</style>
