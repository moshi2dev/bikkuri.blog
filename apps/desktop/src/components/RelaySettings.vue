<script setup lang="ts">
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import { ref } from "vue";
import { connectRelay } from "../lib/nostr";
import { relayUrl } from "../lib/relaySettings";

const input = ref("");
const connecting = ref(false);
const failed = ref(false);

async function updateRelay() {
  if (connecting.value) return;
  connecting.value = true;
  failed.value = false;
  try {
    const relay = await connectRelay(input.value.trim());
    relayUrl.value = relay.url;
    input.value = "";
  } catch {
    failed.value = true;
  } finally {
    connecting.value = false;
  }
}
</script>

<template>
  <dl class="current-relay">
    <dt>現在の接続先</dt>
    <dd><code>{{ relayUrl }}</code></dd>
  </dl>
  <form @submit.prevent="updateRelay">
    <label for="relay-url">変更先のリレーURL</label>
    <InputText
      id="relay-url"
      v-model="input"
      type="url"
      fluid
      required
      :disabled="connecting"
      @input="failed = false"
    />
    <div>
      <Button type="submit" label="接続先を更新" :loading="connecting" :disabled="!input.trim()" />
    </div>
    <p v-if="failed" role="alert">
      変更先に接続できませんでした。現在の接続先は変更されていません。
    </p>
  </form>
</template>

<style scoped>
form {
  display: grid;
  gap: 0.5rem;
}
.current-relay {
  display: grid;
  gap: 0.25rem;
  margin: 0 0 1rem;
}
.current-relay dd {
  margin: 0;
  overflow-wrap: anywhere;
}
</style>
