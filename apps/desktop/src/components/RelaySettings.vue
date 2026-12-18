<script setup lang="ts">
import { useIsMutating, useMutation } from "@tanstack/vue-query";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import { computed, ref } from "vue";
import { connectRelayMutation, publishArticleMutation } from "../lib/articleQueries";
import { relayUrl } from "../lib/relaySettings";

const input = ref("");
const failures = ref(0);
const {
  mutate: connect,
  isPending: connecting,
  isError: failed,
  reset,
} = useMutation(connectRelayMutation);
const pendingPosts = useIsMutating({ mutationKey: publishArticleMutation.mutationKey });
const busy = computed(() => connecting.value || pendingPosts.value > 0);

function clearError() {
  failures.value = 0;
  reset();
}

function updateRelay() {
  if (busy.value || !input.value.trim()) return;
  connect(input.value, {
    onError() {
      failures.value++;
    },
    onSuccess(url) {
      relayUrl.value = url;
      input.value = "";
      failures.value = 0;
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
      @input="clearError"
    />
    <div>
      <Button
        type="submit"
        label="接続先を更新"
        :loading="connecting"
        :disabled="busy || !input.trim()"
      />
    </div>
    <p v-if="failed" role="alert">
      変更先に接続できませんでした。現在の接続先は変更されていません。
      <span v-if="failures > 1">（連続 {{ failures }} 回失敗）</span>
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
