<script setup lang="ts">
import { onMounted, ref } from "vue";
import { articleModel, listArticleModels, selectArticleModel } from "../lib/articleModel";
import type { Model } from "../lib/chatgpt";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { session } from "../lib/session";
import ModelPicker from "./ModelPicker.vue";

const models = ref<Model[]>([]);
const loading = ref(false);
const error = ref("");

async function load(refresh = false) {
  if (!session.value.canRunPrompts || loading.value) return;
  loading.value = true;
  error.value = "";
  try {
    models.value = await listArticleModels(refresh);
  } catch (cause) {
    error.value = getErrorMessage(cause, ERROR_CODES.MODEL_LIST_FAILED);
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <ModelPicker
    :model-value="articleModel"
    :models="models"
    :loading="loading"
    :disabled="!session.canRunPrompts || loading"
    @update:model-value="selectArticleModel"
    @refresh="load(true)"
  />
  <p v-if="error" role="alert">{{ error }}</p>
</template>
