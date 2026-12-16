<script setup lang="ts">
import { LogOut } from "@lucide/vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import { useId } from "vue";

defineProps<{ name: string }>();
const emit = defineEmits<{ confirm: [] }>();
const visible = defineModel<boolean>("visible", { required: true });
const id = useId();

function confirm() {
  visible.value = false;
  emit("confirm");
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    role="alertdialog"
    modal
    dismissable-mask
    :draggable="false"
    :closable="false"
    :aria-labelledby="id"
    :aria-describedby="id + '-description'"
  >
    <template #header>
      <div>
        <LogOut />
        <h2 :id="id">{{ name }}からサインアウトしますか？</h2>
      </div>
    </template>
    <p :id="id + '-description'">びっくりブログでの{{ name }}の接続を解除します。</p>
    <template #footer>
      <Button severity="secondary" outlined autofocus @click="visible = false">キャンセル</Button>
      <Button severity="danger" @click="confirm">サインアウト</Button>
    </template>
  </Dialog>
</template>
