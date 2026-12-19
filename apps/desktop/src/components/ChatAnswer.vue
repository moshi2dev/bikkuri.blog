<script setup lang="ts">
import DOMPurify from "dompurify";
import { computed } from "vue";
import { renderChatMarkdown } from "../lib/chatMarkdown";

const props = defineProps<{ content: string }>();
const html = computed(() =>
  DOMPurify.sanitize(renderChatMarkdown(props.content), {
    ALLOWED_TAGS:
      "p br h1 h2 h3 h4 h5 h6 ul ol li strong em del blockquote pre code hr table thead tbody tr th td a".split(
        " ",
      ),
    ALLOWED_ATTR: ["href", "target", "rel", "start"],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  }),
);
</script>

<template>
  <div class="answer" v-html="html"></div>
</template>

<style scoped>
.answer {
  overflow-wrap: anywhere;
}
.answer :deep(:is(p, ul, ol, blockquote, pre, h1, h2, h3, h4, h5, h6)) {
  margin: 0.6em 0;
}
.answer :deep(:is(h1, h2, h3, h4, h5, h6)) {
  font-size: 1.1em;
}
.answer :deep(:is(ul, ol)) {
  padding-inline-start: 1.5em;
}
.answer :deep(blockquote) {
  padding-inline-start: 0.75em;
  border-inline-start: 3px solid var(--p-surface-300);
}
.answer :deep(pre),
.answer :deep(table) {
  display: block;
  overflow-x: auto;
}
.answer :deep(:is(th, td)) {
  padding: 0.25em 0.5em;
  border: 1px solid var(--p-surface-300);
}
.answer > :deep(:first-child) {
  margin-top: 0;
}
.answer > :deep(:last-child) {
  margin-bottom: 0;
}
</style>
