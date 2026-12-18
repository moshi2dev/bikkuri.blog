<script setup lang="ts">
import Button from "primevue/button";
import Select from "primevue/select";
import { borderless, controlRadius } from "../styles/primevue";
import type { Model } from "../lib/chatgpt";

const pickerTheme = {
  root: { ...borderless, background: "{surface.100}", borderRadius: controlRadius },
  option: { borderRadius: controlRadius },
  dropdown: { color: "{text.color}" },
};

defineProps<{ models: Model[]; loading: boolean; disabled: boolean }>();
defineEmits<{ refresh: [] }>();
const model = defineModel<string>({ required: true });
</script>

<template>
  <Select
    v-model="model"
    :options="models"
    option-label="displayName"
    option-value="slug"
    aria-label="モデルを選択"
    placeholder="モデルを選択"
    :disabled="disabled"
    :loading="loading"
    auto-option-focus
    checkmark
    selection-message="{0} 件選択中"
    empty-selection-message="未選択"
    :dt="pickerTheme"
    class="picker"
  >
    <template #empty>
      <Button
        text
        severity="secondary"
        :loading="loading"
        label="モデルを再取得"
        @click="$emit('refresh')"
      />
    </template>
  </Select>
</template>

<style scoped>
.picker {
  max-width: 100%;
}
</style>
