<script setup lang="ts">
import { RotateCw } from "@lucide/vue";
import Select from "primevue/select";
import type { Model } from "../lib/chatgpt";
import IconButton from "./IconButton.vue";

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
    :empty-message="loading ? '取得中…' : 'モデルがありません。'"
  >
    <template #footer>
      <div class="actions">
        <IconButton
          :icon="RotateCw"
          label="モデル一覧を更新"
          :disabled="loading"
          @click="$emit('refresh')"
        />
      </div>
    </template>
  </Select>
</template>
