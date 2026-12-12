<script setup lang="ts">
import { ArrowRight } from "@lucide/vue";
import { providers, type Provider } from "./providers";

defineProps<{ provider: Provider }>();
</script>

<template>
  <button type="button" class="provider" lang="en">
    <img :src="providers[provider].logo" alt="" width="24" height="24" />
    <span>Sign in with {{ providers[provider].name }}</span>
    <ArrowRight :size="17" :stroke-width="1.75" />
  </button>
</template>

<style scoped>
.provider {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 3rem;
  text-align: start;
  font-weight: 650;
}

.provider svg {
  flex: none;
  margin-inline-start: auto;
  color: var(--ink-muted);
}

img {
  flex: none;
  object-fit: contain;
}
</style>
