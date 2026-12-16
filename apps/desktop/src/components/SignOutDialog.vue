<script setup lang="ts">
import AppButton from "./AppButton.vue";
import { LogOut } from "@lucide/vue";
import { useId, useTemplateRef } from "vue";

defineProps<{ name: string }>();
const emit = defineEmits<{ confirm: [] }>();
const dialog = useTemplateRef<HTMLDialogElement>("dialog");
const id = useId();

defineExpose({ open: () => dialog.value?.showModal() });
</script>

<template>
  <dialog
    ref="dialog"
    class="popup"
    :aria-labelledby="`${id}-title`"
    :aria-describedby="`${id}-description`"
    @click.self="dialog?.close()"
  >
    <form method="dialog">
      <span class="mark"><LogOut :size="19" :stroke-width="1.75" /></span>
      <h2 :id="`${id}-title`">{{ name }}からサインアウトしますか？</h2>
      <p :id="`${id}-description`">びっくりブログでの{{ name }}の接続を解除します。</p>
      <div class="controls actions">
        <AppButton type="submit" autofocus>キャンセル</AppButton>
        <AppButton type="submit" variant="danger" @click="emit('confirm')">サインアウト</AppButton>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
dialog {
  width: min(25rem, calc(100vw - 2rem));
  padding: 0;
}

dialog::backdrop {
  background: #20192336;
}

form {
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
  margin-top: 1.25rem;
}
</style>
