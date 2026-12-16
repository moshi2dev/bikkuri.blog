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
    <Chip :label="message.content" />
  </li>
  <li v-else class="prose" aria-label="ChatGPT" v-html="reply" />
</template>
