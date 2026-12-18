<script setup lang="ts">
import { Globe } from "@lucide/vue";
import Button from "primevue/button";
import { toggleWebSearch, webSearch } from "../lib/articleChatWebSearch";
</script>

<template>
  <Button
    type="button"
    aria-label="Web検索を使う"
    :severity="webSearch ? 'primary' : 'secondary'"
    :outlined="!webSearch"
    :aria-pressed="webSearch"
    size="small"
    @click="toggleWebSearch"
  >
    <Globe :size="18" aria-hidden="true" />
    <span class="label">
      Web検索
      <span class="status" :class="{ hidden: !webSearch }">ON</span>
      <span class="status" :class="{ hidden: webSearch }">OFF</span>
    </span>
  </Button>
</template>

<style scoped>
.label {
  display: inline-grid;
  column-gap: 0.25em;
}
.status {
  grid-area: 1 / 2;
  text-align: start;
}
.hidden {
  visibility: hidden;
}
</style>
