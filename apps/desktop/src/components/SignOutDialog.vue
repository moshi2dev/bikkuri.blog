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
    class="popup confirmation"
    :aria-labelledby="`${id}-title`"
    :aria-describedby="`${id}-description`"
    @click.self="dialog?.close()"
  >
    <form method="dialog">
      <span class="mark"><LogOut /></span>
      <h2 :id="`${id}-title`">{{ name }}からサインアウトしますか？</h2>
      <p :id="`${id}-description`">びっくりブログでの{{ name }}の接続を解除します。</p>
      <div class="actions">
        <AppButton type="submit" autofocus>キャンセル</AppButton>
        <AppButton type="submit" variant="danger" @click="emit('confirm')">サインアウト</AppButton>
      </div>
    </form>
  </dialog>
</template>
