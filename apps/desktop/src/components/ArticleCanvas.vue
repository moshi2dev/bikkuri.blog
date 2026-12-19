<script setup lang="ts">
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import { useToast } from "primevue/usetoast";
import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import { articleGeneration, editArticle, generateArticle } from "../lib/articleGeneration";
import type { ArticleEdit } from "../lib/articleChatEdit";
import { articleModel, listArticleModels, selectArticleModel } from "../lib/articleModel";
import type { Model } from "../lib/ai";
import { ERROR_CODES, getErrorMessage } from "../lib/errors";
import { session } from "../lib/session";
import ArticleChat from "./ArticleChat.vue";
import GeneratedArticleView from "./GeneratedArticleView.vue";
import ModelPicker from "./ModelPicker.vue";
import OsuPlayer from "./OsuPlayer.vue";

const props = defineProps<{ id: string; prompt: string; autoGenerate: boolean }>();
const initial = articleGeneration(props.id);
const generation = shallowRef(initial.status === "idle" ? undefined : initial);
const context = computed(() => generation.value?.blocks.map(({ text }) => text).join("\n\n") ?? "");
function applyEdits(edits: ArticleEdit[]) {
  if (generation.value) editArticle(props.id, generation.value, edits);
}
const choices = ref<Model[]>([]);
const draft = ref("");
const dialog = ref(false);
const loading = ref(false);
const modelError = ref("");
const toast = useToast();
let disposed = false;
onScopeDispose(() => (disposed = true));

function activate(model: string, retry = false) {
  if (disposed || !session.value.canRunPrompts) return;
  const next = articleGeneration(props.id);
  generation.value = next;
  if (next.status === "idle" || retry)
    void generateArticle(props.id, next, props.prompt, model, choices.value);
}

async function prepare(refresh = false) {
  if (loading.value || generation.value) return;
  loading.value = true;
  modelError.value = "";
  if (!articleModel.value) dialog.value = true;
  try {
    choices.value = await listArticleModels(refresh);
    if (choices.value.some(({ slug }) => slug === articleModel.value)) {
      dialog.value = false;
      activate(articleModel.value);
    } else {
      draft.value = choices.value[0]?.slug ?? "";
      dialog.value = true;
    }
  } catch (error) {
    modelError.value = getErrorMessage(error, ERROR_CODES.MODEL_LIST_FAILED);
    dialog.value = true;
  } finally {
    loading.value = false;
  }
}

function commitModel() {
  if (!choices.value.some(({ slug }) => slug === draft.value)) return;
  selectArticleModel(draft.value);
  dialog.value = false;
  activate(draft.value, true);
}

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
    if (allowed && props.autoGenerate) void prepare();
  },
  { immediate: true },
);
</script>

<template>
  <div class="canvas">
    <GeneratedArticleView
      v-if="generation && (generation.status !== 'failed' || generation.blocks.length)"
      :article="generation"
      :building="generation.status === 'building'"
    />
    <div v-else-if="!generation" class="status">
      <p v-if="!session.canRunPrompts" role="status">プラン利用を許可して再接続してください。</p>
      <Button
        v-else-if="!dialog && !loading"
        type="button"
        label="モデルを選ぶ"
        @click="prepare()"
      />
    </div>
    <div v-if="generation?.status === 'failed'" class="status">
      <div role="alert">
        <strong>記事を生成できませんでした</strong>
        <p>{{ generation.error }}</p>
      </div>
      <div class="recovery-actions">
        <Button
          type="button"
          label="もう一度生成"
          :disabled="!session.canRunPrompts"
          @click="activate(generation.model, true)"
        />
        <Button
          type="button"
          label="モデルを変更"
          severity="secondary"
          :disabled="!session.canRunPrompts"
          @click="
            draft = generation.model;
            dialog = true;
          "
        />
      </div>
    </div>
    <ArticleChat
      v-if="generation?.status === 'ready'"
      :article-id="id"
      :blocks="generation.blocks"
      :apply-edits="applyEdits"
      :models="generation.models"
      :model="generation.model"
    />
    <OsuPlayer v-if="generation?.status === 'ready'" :article="context" :model="generation.model" />
    <Dialog v-model:visible="dialog" modal header="記事生成モデルを選ぶ">
      <ModelPicker
        v-model="draft"
        :models="choices"
        :loading="loading"
        :disabled="loading"
        @refresh="prepare(true)"
      />
      <p v-if="modelError" role="alert">{{ modelError }}</p>
      <template #footer>
        <Button
          type="button"
          label="この記事を生成"
          :disabled="!draft || loading"
          @click="commitModel"
        />
      </template>
    </Dialog>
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
.recovery-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
}
</style>
