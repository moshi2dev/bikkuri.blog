<script setup lang="ts">
import { computed } from "vue";
import type { Message } from "../lib/conversation";
import { renderReply } from "../lib/reply";

const props = defineProps<{ message: Message }>();
const reply = computed(() => renderReply(props.message.content, props.message.citations));
</script>

<template>
  <li v-if="message.role === 'user'" class="question" aria-label="あなた">{{ message.content }}</li>
  <li v-else class="prose" aria-label="ChatGPT" v-html="reply" />
</template>

<style scoped>
.question {
  width: fit-content;
  max-width: 85%;
  margin-inline-start: auto;
  padding: var(--space-sm) var(--space-lg);
  border-radius: var(--radius-surface);
  background: var(--surface-active);
  white-space: pre-wrap;
}
</style>
