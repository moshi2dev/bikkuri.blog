<script setup lang="ts">
import { LogOut } from "@lucide/vue";
import { ref, watch } from "vue";
import { isAvatarUrl } from "./avatar";
import { providers, type Provider } from "./providers";

const props = defineProps<{
  provider: Provider;
  identity: string;
  url?: string;
  pending: boolean;
}>();
const emit = defineEmits<{ signOut: [] }>();
const avatar = ref<string>();

watch(
  () => [props.provider, props.identity],
  (_, __, onCleanup) => {
    avatar.value = undefined;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    void (async () => {
      const response = await fetch(providers[props.provider].avatarEndpoint, {
        signal: controller.signal,
      });
      if (!response.ok) return;
      const data: unknown = await response.json();
      if (
        !controller.signal.aborted &&
        typeof data === "object" &&
        data !== null &&
        "url" in data &&
        isAvatarUrl(data.url)
      )
        avatar.value = data.url;
    })().catch(() => {});
  },
  { immediate: true },
);
</script>

<template>
  <div class="account-row">
    <span class="account-mark" :class="{ 'account-mark--avatar': avatar }">
      <img
        v-if="avatar"
        class="avatar"
        :src="avatar"
        alt=""
        width="34"
        height="34"
        referrerpolicy="no-referrer"
        @error="avatar = undefined"
      />
      <img
        class="brand"
        :src="providers[provider].logo"
        :alt="providers[provider].name"
        width="20"
        height="20"
      />
    </span>
    <a v-if="url" :href="url" :title="identity" class="identity">{{ identity }}</a>
    <span v-else :title="identity" class="identity">{{ identity }}</span>
    <button
      type="button"
      :disabled="pending"
      :aria-label="`${providers[provider].name}からサインアウト`"
      :title="`${providers[provider].name}からサインアウト`"
      @click="emit('signOut')"
    >
      <LogOut :size="17" :stroke-width="1.75" />
    </button>
  </div>
</template>

<style scoped>
.account-row {
  display: grid;
  grid-template-columns: 2.125rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.7rem;
  min-height: 2.75rem;
}

.account-mark {
  position: relative;
  display: grid;
  place-items: center;
  width: 2.125rem;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--surface-muted);
}

.brand {
  object-fit: contain;
}

.account-mark--avatar .brand {
  position: absolute;
  inset: auto -0.15rem -0.15rem auto;
  box-sizing: content-box;
  width: 0.9rem;
  height: 0.9rem;
  padding: 0.16rem;
  border: 1px solid var(--line);
  border-radius: 50%;
  background: var(--surface);
}

.avatar {
  object-fit: cover;
  border-radius: 50%;
}

.identity {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

button {
  display: grid;
  place-items: center;
  width: 2.75rem;
  padding: 0;
  border-color: transparent;
  color: var(--ink-muted);
}

button:not(:disabled):hover {
  border-color: transparent;
  background: var(--surface-muted);
}
</style>
