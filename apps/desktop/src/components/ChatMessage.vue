<script setup lang="ts">
import { computed } from "vue";
import type { Message } from "../lib/conversation";
import { renderReply } from "../lib/reply";

const props = defineProps<{ message: Message }>();
const reply = computed(() => renderReply(props.message.content, props.message.citations));
</script>

<template>
  <li v-if="message.role === 'user'" class="question" aria-label="あなた">{{ message.content }}</li>
  <li v-else class="reply" aria-label="ChatGPT" v-html="reply" />
</template>

<style scoped>
.question {
  width: fit-content;
  max-width: 85%;
  margin-inline-start: auto;
  padding: 0.65rem 1rem;
  border-radius: var(--radius-surface);
  background: var(--surface-active);
  white-space: pre-wrap;
}
.reply {
  line-height: 1.8;
  overflow-x: auto;
}
.reply :deep(:is(h1, h2, h3, h4, h5, h6)) {
  font-size: 1.125rem;
  line-height: 1.45;
  margin: 1.25em 0 0.5em;
}
.reply :deep(:is(ul, ol)) {
  padding-inline-start: 1.4em;
}
.reply :deep(li + li) {
  margin-top: 0.4em;
}
.reply :deep(ul li::marker) {
  color: var(--accent);
}
.reply :deep(pre) {
  overflow: auto;
  background: var(--surface);
  padding: 1rem;
  border-radius: var(--radius-control);
}
.reply > :deep(:first-child) {
  margin-top: 0;
}
.reply > :deep(:last-child) {
  margin-bottom: 0;
}
</style>
