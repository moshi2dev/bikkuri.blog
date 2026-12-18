<script setup lang="ts">
import { Zap } from "@lucide/vue";
import Popover from "primevue/popover";
import { useTemplateRef } from "vue";
import type { Article } from "../lib/articles";
import BikkuriBangButton from "./BikkuriBangButton.vue";
import IconButton from "./IconButton.vue";

defineProps<{ article: Article }>();
const popover = useTemplateRef<InstanceType<typeof Popover>>("popover");
</script>

<template>
  <IconButton :icon="Zap" label="びっくりバン" @click="popover?.toggle($event)" />
  <Popover ref="popover" aria-label="びっくりバン" class="tip-popover">
    <BikkuriBangButton :article="article" />
  </Popover>
</template>

<style scoped>
.tip-popover {
  max-width: min(28rem, calc(100vw - 2rem));
  overflow-wrap: anywhere;
}
</style>
