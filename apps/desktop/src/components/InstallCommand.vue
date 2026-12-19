<script setup lang="ts">
import { PhCheck, PhCopySimple, PhTerminalWindow } from "@phosphor-icons/vue";
import Button from "primevue/button";
import { useToast } from "primevue/usetoast";
import { ref } from "vue";

const props = defineProps<{ label: string; command: string }>();
const copied = ref(false);
const toast = useToast();

async function copy() {
  try {
    await navigator.clipboard.writeText(props.command);
    copied.value = true;
  } catch {
    toast.add({ severity: "error", summary: "コピーできませんでした。", life: 4000 });
  }
}
</script>

<template>
  <div class="install-command">
    <div class="command-header">
      <h2><PhTerminalWindow :size="16" aria-hidden="true" />{{ label }}</h2>
      <Button
        type="button"
        text
        size="small"
        severity="secondary"
        :aria-label="copied ? `${label}をコピーしました` : `${label}をコピー`"
        :title="copied ? 'コピー済み' : 'コピー'"
        @click="copy"
      >
        <component :is="copied ? PhCheck : PhCopySimple" :size="16" aria-hidden="true" />
      </Button>
    </div>
    <pre tabindex="0" :aria-label="label"><code>{{ command }}</code></pre>
  </div>
</template>

<style scoped>
.install-command {
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--p-surface-300);
  border-radius: 0.75rem;
  background: var(--p-surface-0);
}
.command-header,
h2 {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}
.command-header {
  justify-content: space-between;
  padding-inline: 0.65rem 0.3rem;
}
h2 {
  margin: 0;
  font-size: 0.85rem;
}
pre {
  margin: 0;
  padding: 0.45rem 0.65rem;
  overflow-x: auto;
  background: var(--p-surface-50);
  font-size: 0.78rem;
}
</style>
