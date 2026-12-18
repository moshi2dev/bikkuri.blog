<script setup lang="ts">
import { Globe } from "@lucide/vue";
import Button from "primevue/button";
import { toggleWebSearch, webSearch } from "../lib/articleChatWebSearch";
</script>

<template>
  <Button
    type="button"
    :label="webSearch ? 'Web検索 ON' : 'Web検索 OFF'"
    aria-label="Web検索を使う"
    :severity="webSearch ? 'primary' : 'secondary'"
    :outlined="!webSearch"
    :aria-pressed="webSearch"
    size="small"
    @click="toggleWebSearch"
  >
    <template #icon><Globe :size="18" aria-hidden="true" /></template>
  </Button>
</template>
