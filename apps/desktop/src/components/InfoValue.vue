<script setup lang="ts">
import { Info } from "@lucide/vue";
import Button from "primevue/button";
import Popover from "primevue/popover";
import vTooltip from "primevue/tooltip";
import { useTemplateRef } from "vue";

defineProps<{ label: string; value: string }>();
const popover = useTemplateRef<InstanceType<typeof Popover>>("popover");
</script>

<template>
  <Button
    v-tooltip.top="{
      value: `${label}: ${value}`,
      pt: { text: { style: { overflowWrap: 'anywhere' } } },
    }"
    type="button"
    rounded
    text
    size="small"
    severity="secondary"
    :aria-label="label"
    @click="popover?.toggle($event)"
  >
    <template #icon><Info :size="16" /></template>
  </Button>
  <Popover ref="popover" :aria-label="label">
    <slot><code>{{ value }}</code></slot>
  </Popover>
</template>

<style scoped>
code {
  display: block;
  max-width: min(19rem, 70vw);
  overflow-wrap: anywhere;
}
</style>
