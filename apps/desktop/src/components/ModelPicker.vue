<script setup lang="ts">
import { RotateCw, X } from "@lucide/vue";
import Select from "primevue/select";
import { useId, useTemplateRef } from "vue";
import type { Model } from "../lib/chatgpt";
import IconButton from "./IconButton.vue";

defineProps<{ models: Model[]; loading: boolean; disabled: boolean }>();
const emit = defineEmits<{ refresh: [] }>();
const model = defineModel<string>({ required: true });
const labelId = useId();
const picker = useTemplateRef<InstanceType<typeof Select>>("picker");

function close() {
  picker.value?.hide();
  document.getElementById(labelId)?.focus();
}
</script>

<template>
  <Select
    ref="picker"
    :label-id="labelId"
    v-model="model"
    :options="models"
    option-label="displayName"
    option-value="slug"
    aria-label="モデルを選択"
    placeholder="モデルを選択"
    :disabled="disabled"
    :loading="loading"
    filter
    auto-filter-focus
    auto-option-focus
    reset-filter-on-hide
    checkmark
    filter-message="{0} 件の候補があります"
    selection-message="{0} 件選択中"
    empty-selection-message="未選択"
    :empty-message="loading ? '取得中…' : 'モデルがありません。'"
    filter-placeholder="モデルを検索"
    empty-filter-message="該当するモデルがありません。"
    :pt="{ pcFilter: { root: { 'aria-label': 'モデルを検索' } } }"
  >
    <template #footer>
      <div class="select-actions">
        <IconButton
          :icon="RotateCw"
          label="モデル一覧を更新"
          :disabled="loading"
          @click="emit('refresh')"
        />
        <IconButton :icon="X" label="閉じる" @click="close" />
      </div>
    </template>
  </Select>
</template>
