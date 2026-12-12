<script setup lang="ts">
import { LogOut } from "@lucide/vue";
import { useId, useTemplateRef } from "vue";

defineProps<{ name: string }>();
const emit = defineEmits<{ confirm: [] }>();
const dialog = useTemplateRef("dialog");
const cancel = useTemplateRef("cancel");
const id = useId();

function open() {
  dialog.value?.showModal();
  cancel.value?.focus();
}

function close() {
  dialog.value?.close();
}

function confirm() {
  close();
  emit("confirm");
}

defineExpose({ open });
</script>

<template>
  <dialog
    ref="dialog"
    class="confirmation"
    :aria-labelledby="`${id}-title`"
    :aria-describedby="`${id}-description`"
    @click.self="close"
  >
    <div class="dialog-content">
      <span class="mark"><LogOut :size="19" :stroke-width="1.75" /></span>
      <h2 :id="`${id}-title`">{{ name }}からサインアウトしますか？</h2>
      <p :id="`${id}-description`">びっくりブログでの{{ name }}の接続を解除します。</p>
      <div class="actions">
        <button ref="cancel" type="button" @click="close">キャンセル</button>
        <button type="button" class="destructive" @click="confirm">サインアウト</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.confirmation {
  width: min(25rem, calc(100vw - 2rem));
  padding: 0;
  border: 1px solid var(--line);
  border-radius: var(--radius-surface);
  background: var(--surface);
  color: var(--ink);
  box-shadow: var(--elevation-popover);
}

.confirmation::backdrop {
  background: #20192336;
}

.dialog-content {
  padding: 1.25rem;
}

.mark {
  display: grid;
  place-items: center;
  width: 2.5rem;
  aspect-ratio: 1;
  border-radius: 0.75rem;
  background: #f8edf1;
  color: #8c304f;
}

h2 {
  margin: 0.85rem 0 0.35rem;
  font-size: 1.15rem;
  line-height: 1.4;
}

p {
  margin: 0;
  color: var(--ink-muted);
  font-size: 0.9rem;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: end;
  gap: 0.5rem;
  margin-top: 1.25rem;
}

.destructive {
  border-color: #8c304f;
  background: #8c304f;
  color: #fff;
}

.destructive:is(:hover, :focus-visible) {
  border-color: #70263f;
  background: #70263f;
}
</style>
