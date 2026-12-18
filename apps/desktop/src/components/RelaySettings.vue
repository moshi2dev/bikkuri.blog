<script setup lang="ts">
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import { ref } from "vue";
import { connectRelay } from "../lib/nostr";
import { relayUrl } from "../lib/relaySettings";

const input = ref(relayUrl.value);
const connecting = ref(false);
const failed = ref(false);

async function updateRelay() {
  if (connecting.value) return;
  connecting.value = true;
  failed.value = false;
  try {
    const relay = await connectRelay(input.value.trim());
    relayUrl.value = input.value = relay.url;
  } catch {
    failed.value = true;
  } finally {
    connecting.value = false;
  }
}
</script>

<template>
  <form @submit.prevent="updateRelay">
    <label for="relay-url">リレーURL</label>
    <InputText id="relay-url" v-model="input" type="url" fluid required :disabled="connecting" />
    <div>
      <Button type="submit" label="接続先を更新" :loading="connecting" />
    </div>
    <p v-if="failed" role="alert">リレーに接続できませんでした。</p>
  </form>
</template>

<style scoped>
form {
  display: grid;
  gap: 0.5rem;
}
</style>
