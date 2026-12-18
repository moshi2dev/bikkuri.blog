<script setup lang="ts">
import { useIsMutating, useMutation } from "@tanstack/vue-query";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import { computed, ref } from "vue";
import { connectRelayMutation, publishArticleMutation } from "../lib/articleQueries";
import { relayUrl } from "../lib/relaySettings";

const input = ref("");
const {
  mutate: connect,
  isPending: connecting,
  isError: failed,
  submittedAt,
  reset,
} = useMutation(connectRelayMutation);
const pendingPosts = useIsMutating({ mutationKey: publishArticleMutation.mutationKey });
const busy = computed(() => connecting.value || pendingPosts.value > 0);

function updateRelay() {
  if (busy.value || !input.value.trim()) return;
  connect(input.value, {
    onSuccess(url) {
      relayUrl.value = url;
      input.value = "";
    },
  });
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
      :disabled="busy"
      @input="reset()"
    />
    <div>
      <Button
        type="submit"
        :label="connecting ? '接続中…' : '接続先を更新'"
        :loading="connecting"
        :disabled="busy || !input.trim()"
      />
    </div>
    <p v-if="failed" :key="submittedAt" class="connection-error" role="alert">
      変更先に接続できませんでした。現在の接続先は変更されていません。
    </p>
  </form>
</template>

<style scoped>
form {
  display: grid;
  gap: 0.5rem;
}
.connection-error {
  margin: 0;
  padding: 0.75rem;
  border-radius: var(--p-border-radius-md);
  color: var(--p-red-800);
  background: var(--p-red-50);
  animation: highlight-error 800ms ease-out;
}
@keyframes highlight-error {
  from {
    background: var(--p-red-200);
  }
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
