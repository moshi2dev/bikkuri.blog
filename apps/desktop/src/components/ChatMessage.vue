<script setup lang="ts">
import Chip from "primevue/chip";
import { computed } from "vue";
import type { Message } from "../lib/conversation";
import { renderReply } from "../lib/reply";

const props = defineProps<{ message: Message }>();
const reply = computed(() => renderReply(props.message.content, props.message.citations));
</script>

<template>
  <li v-if="message.role === 'user'" class="question" aria-label="あなた">
    <Chip class="bubble" :label="message.content" />
  </li>
  <li v-else class="reply" aria-label="ChatGPT" v-html="reply" />
</template>

<style scoped>
.question {
  margin-block: 1.5rem;
  text-align: end;
}
.bubble {
  max-width: 85%;
  white-space: pre-wrap;
  text-align: start;
}
.reply,
.reply :deep(pre) {
  overflow: auto;
}
</style>
