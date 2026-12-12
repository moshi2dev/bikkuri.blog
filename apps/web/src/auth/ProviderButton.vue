<script setup lang="ts">
import blossom from "./assets/openai-blossom.svg";
import osu from "./assets/osu.png";

defineProps<{ provider: "chatgpt" | "osu" }>();
const brands = {
  chatgpt: { name: "ChatGPT", logo: blossom },
  osu: { name: "osu!", logo: osu },
};
</script>

<template>
  <button type="button" class="provider" lang="en">
    <img :src="brands[provider].logo" alt="" width="26" height="26" />
    <span>Sign in with {{ brands[provider].name }}</span>
  </button>
</template>

<style scoped>
.provider {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  min-height: 3.25rem;
  text-align: start;
  font-weight: 650;
  box-shadow: var(--shadow);
}

img {
  flex: none;
  object-fit: contain;
}
</style>
