<script setup lang="ts">
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import { useToast } from "primevue/usetoast";
import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import {
  articleGeneration,
  editArticle,
  generateArticle,
  regenerateArticle,
} from "../lib/articleGeneration";
import type { ArticleChanges } from "../lib/articleChatEdit";
import { listArticleModels, selectArticleModel, selectedArticleModel } from "../lib/articleModel";
import type { Model, Reply } from "../lib/ai";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { session } from "../lib/session";
import ArticleChat from "./ArticleChat.vue";
import GeneratedArticleView from "./GeneratedArticleView.vue";
import ModelPicker from "./ModelPicker.vue";
import OsuPlayer from "./OsuPlayer.vue";

const props = defineProps<{ id: string; prompt: string }>();
const initial = articleGeneration(props.id);
const generation = shallowRef(initial.status === "idle" ? undefined : initial);
function applyChanges(changes: ArticleChanges) {
  if (generation.value) editArticle(props.id, generation.value, changes);
}
function regenerate(reply: Reply) {
  if (generation.value) regenerateArticle(props.id, generation.value, reply);
}
const choices = ref<Model[]>([]);
const choosing = ref(false);
const selected = computed(() => selectedArticleModel(choices.value));
const loading = ref(false);
const generating = computed(() => loading.value || generation.value?.status === "building");
const modelError = ref("");
const toast = useToast();
let disposed = false;
onScopeDispose(() => (disposed = true));

async function prepare(replace = false) {
  if (generating.value || !session.value.canRunPrompts) return;
  loading.value = true;
  const refresh = !!modelError.value;
  modelError.value = "";
  try {
    choices.value = await listArticleModels(refresh);
    if (disposed || !session.value.canRunPrompts) return;
    if (!choices.value.length) throw new Error(ERROR_CODES.MODEL_LIST_FAILED);
    const model = selected.value;
    choosing.value = !model;
    if (!model) return;
    const next = articleGeneration(props.id);
    generation.value = next;
    const error = await generateArticle(
      props.id,
      next,
      props.prompt,
      model,
      choices.value,
      replace,
    );
    if (error && !disposed) toast.add({ severity: "error", summary: error, life: 6000 });
  } catch (error) {
    modelError.value = getErrorMessage(error, ERROR_CODES.MODEL_LIST_FAILED);
  } finally {
    loading.value = false;
  }
}

defineExpose({ generating, regenerateFromPrompt: () => prepare(true) });

watch(
  () => generation.value?.searchUnavailable,
  (unavailable) => {
    if (unavailable)
      toast.add({
        severity: "warn",
        summary: "Web 検索が利用できなかったため、検索なしで記事を生成しました。",
        life: 6000,
      });
  },
);

watch(
  () => session.value.canRunPrompts,
  (allowed) => {
    if (allowed && !generation.value) void prepare();
  },
  { immediate: true },
);
</script>

<template>
  <div class="canvas">
    <Dialog
      v-model:visible="choosing"
      modal
      header="記事生成モデルを選ぶ"
      style="width: min(23rem, 94vw)"
    >
      <ModelPicker
        :model-value="selected ?? ''"
        :models="choices"
        :loading="loading"
        :disabled="!session.canRunPrompts || loading"
        @update:model-value="selectArticleModel"
      />
      <template #footer>
        <Button type="button" severity="secondary" label="キャンセル" @click="choosing = false" />
        <Button
          type="button"
          :label="generation?.status === 'ready' ? '記事を再生成' : '記事を生成'"
          :disabled="!session.canRunPrompts || loading || !selected"
          @click="prepare(generation?.status === 'ready')"
        />
      </template>
    </Dialog>
    <GeneratedArticleView
      v-if="generation && (generation.status !== 'failed' || generation.blocks.length)"
      :article="generation"
      :building="generation.status === 'building'"
    />
    <div v-else-if="!generation" class="status">
      <p v-if="!session.canRunPrompts" role="status">プラン利用を許可して再接続してください。</p>
      <Button v-else type="button" label="記事を生成" :loading="loading" @click="prepare()" />
    </div>
    <div v-if="generation?.status === 'failed'" class="status">
      <div role="alert">
        <strong>記事を生成できませんでした</strong>
        <p>{{ generation.error }}</p>
      </div>
      <Button
        type="button"
        label="もう一度生成"
        :loading="loading"
        :disabled="!session.canRunPrompts"
        @click="prepare()"
      />
    </div>
    <ArticleChat
      v-if="generation?.status === 'ready'"
      :article-id="id"
      :article="generation"
      :apply-changes="applyChanges"
      :regenerate="regenerate"
      :models="generation.models"
      :model="generation.model"
    />
    <OsuPlayer
      v-if="generation?.status === 'ready'"
      :article="generation.blocks.map(({ text }) => text).join('\n\n')"
      :model="generation.model"
    />
    <p v-if="modelError" role="alert" class="status">{{ modelError }}</p>
  </div>
</template>

<style scoped>
.canvas {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  height: 100%;
  box-sizing: border-box;
}
.canvas:has(.osu-player) {
  --osu-bar-space: calc(3.9rem + env(safe-area-inset-bottom));
  --chat-dock-min-bottom: calc(var(--osu-bar-space) + 0.65rem);
  padding-bottom: var(--osu-bar-space);
}
@media (max-width: 42rem) {
  .canvas:has(.osu-player) {
    --osu-bar-space: calc(6rem + env(safe-area-inset-bottom));
  }
}
.status {
  justify-self: center;
  align-self: center;
  margin: 1rem;
  text-align: center;
}
</style>
