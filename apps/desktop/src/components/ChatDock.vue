<script setup lang="ts">
import { MessageCircle, X } from "@lucide/vue";
import { nextTick, ref, useId, useTemplateRef } from "vue";
import ActionBar from "./ActionBar.vue";
import IconButton from "./IconButton.vue";

const open = ref(false);
const id = useId();
const panel = useTemplateRef("panel");
const launcher = useTemplateRef<InstanceType<typeof IconButton>>("launcher");

async function show() {
  open.value = true;
  await nextTick();
  panel.value?.querySelector("textarea")?.focus();
}

async function close() {
  open.value = false;
  await nextTick();
  if (launcher.value?.$el instanceof HTMLElement) launcher.value.$el.focus();
}
</script>

<template>
  <div class="chat-dock">
    <IconButton
      v-show="!open"
      ref="launcher"
      :icon="MessageCircle"
      label="この記事について質問"
      primary
      :aria-expanded="open"
      :aria-controls="id"
      @click="show"
    />
    <section
      v-show="open"
      :id="id"
      ref="panel"
      class="chat-panel"
      aria-label="この記事について質問"
      @keydown.esc.stop="close"
    >
      <ActionBar class="chat-panel-header">
        <strong>この記事について質問</strong>
        <template #end>
          <slot name="actions" />
          <IconButton :icon="X" label="質問パネルを閉じる" @click="close" />
        </template>
      </ActionBar>
      <slot />
    </section>
  </div>
</template>

<style scoped>
.chat-dock {
  position: fixed;
  z-index: 2;
  inset-inline-end: clamp(1rem, 5vw, 5rem);
  bottom: max(
    var(--chat-dock-min-bottom, 0px),
    clamp(1rem, 12vh, 7rem),
    env(safe-area-inset-bottom)
  );
}
.chat-panel {
  display: flex;
  flex-direction: column;
  width: min(26rem, calc(100vw - 2 * clamp(1rem, 5vw, 5rem)));
  max-height: 68dvh;
  overflow: auto;
  border: 1px solid var(--p-surface-300);
  border-radius: var(--p-card-border-radius);
  background: var(--p-surface-0);
  box-shadow:
    0 4px 12px #29242d1f,
    0 20px 48px #29242d33;
}
.chat-panel-header {
  flex: none;
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 0.5rem 0.75rem 0.5rem 1rem;
  border-bottom: 1px solid var(--p-surface-200);
  border-radius: 0;
  background: var(--p-surface-100);
}
</style>
