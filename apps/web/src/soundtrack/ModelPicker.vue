<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from "vue";
import type { ChatGptModel } from "../auth/chatgpt-models";

const props = defineProps<{ models: ChatGptModel[]; loading: boolean; disabled: boolean }>();
const emit = defineEmits<{ refresh: [] }>();
const model = defineModel<string>({ required: true });
const dialog = useTemplateRef("dialog");
const input = useTemplateRef("search");
const trigger = useTemplateRef("trigger");
const id = useId();
const query = ref("");
const active = ref(0);
const opened = ref(false);
const selected = computed(() => props.models.find(({ slug }) => slug === model.value));
const options = computed(() => {
  const filter = query.value.trim().toLowerCase();
  return props.models.filter(({ displayName }) => displayName.toLowerCase().includes(filter));
});

async function open() {
  query.value = "";
  dialog.value?.showModal();
  opened.value = true;
  await nextTick();
  active.value = Math.max(
    0,
    options.value.findIndex(({ slug }) => slug === model.value),
  );
  input.value?.focus();
}

function choose(option: ChatGptModel) {
  model.value = option.slug;
  dialog.value?.close();
}

function move(step: number) {
  if (!options.value.length) return;
  const last = options.value.length - 1;
  active.value = Math.max(0, Math.min(last, active.value + step));
  document.getElementById(`${id}-${active.value}`)?.scrollIntoView({ block: "nearest" });
}

function pickActive(event: KeyboardEvent) {
  if (event.isComposing) return;
  event.preventDefault();
  const option = options.value[active.value];
  if (option) choose(option);
}

function close() {
  opened.value = false;
  trigger.value?.focus();
}

watch(options, () => {
  active.value = 0;
});
</script>

<template>
  <button
    ref="trigger"
    class="model-trigger"
    type="button"
    aria-haspopup="dialog"
    :aria-expanded="opened"
    :disabled="disabled"
    @click="open"
  >
    {{ selected?.displayName ?? "モデルを選択" }}
  </button>
  <dialog
    ref="dialog"
    class="model-picker"
    aria-label="モデルを選択"
    @close="close"
    @click.self="dialog?.close()"
  >
    <div class="picker-content">
      <input
        ref="search"
        v-model="query"
        class="model-search"
        type="search"
        role="combobox"
        aria-label="モデルを検索"
        aria-autocomplete="list"
        :aria-expanded="opened"
        :aria-controls="id"
        :aria-activedescendant="options[active] ? `${id}-${active}` : undefined"
        placeholder="モデルを検索"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter="pickActive"
      />
      <ul :id="id" role="listbox" aria-label="モデル一覧">
        <li
          v-for="(option, offset) in options"
          :id="`${id}-${offset}`"
          :key="option.slug"
          role="option"
          :aria-selected="model === option.slug"
          :class="{ active: active === offset }"
          @mouseenter="active = offset"
          @mousedown.prevent
          @click="choose(option)"
        >
          <span>{{ option.displayName }}</span>
          <span v-if="model === option.slug" aria-hidden="true">✓</span>
        </li>
      </ul>
      <p v-if="!options.length" role="status">
        {{ loading ? "取得中…" : "該当するモデルがありません。" }}
      </p>
      <footer>
        <button type="button" :disabled="loading" @click="emit('refresh')">モデル一覧を更新</button>
        <button type="button" @click="dialog?.close()">閉じる</button>
      </footer>
    </div>
  </dialog>
</template>

<style scoped>
.model-trigger {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  min-height: 2.5rem;
  border-color: transparent;
  border-radius: 999px;
  background: #f3f0f4;
}

.model-trigger:not(:disabled):hover,
.model-trigger:focus-visible {
  border-color: transparent;
  background: #ebe5ee;
}

.model-trigger:focus-visible {
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.model-trigger::after {
  width: 0.4rem;
  height: 0.4rem;
  border: solid currentColor;
  border-width: 0 1.5px 1.5px 0;
  transform: translateY(-25%) rotate(45deg);
  content: "";
}

.model-picker {
  width: min(26rem, calc(100vw - 2rem));
  max-height: calc(100svh - 2rem);
  padding: 0;
  border: 1px solid var(--line);
  border-radius: var(--radius-surface);
  background: var(--surface);
  color: var(--ink);
  box-shadow:
    0 8px 16px #29242d12,
    0 28px 64px #29242d24;
}

.model-picker::backdrop {
  background: #20192329;
}

.model-search {
  width: 100%;
  padding: 0.85rem 1rem;
  border: 0;
  border-bottom: 1px solid var(--line);
  border-radius: 0;
}

.model-search:focus {
  outline: 0;
  border-bottom-color: var(--focus-line);
}

ul {
  max-height: min(46svh, 19rem);
  overflow: auto;
  margin: 0;
  padding: 0.35rem;
  list-style: none;
}

li {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.55rem 0.65rem;
  border-radius: 0.6rem;
  cursor: pointer;
}

li.active {
  background: #f3edf3;
}

p,
footer {
  margin: 0;
  padding: 0.5rem 0.8rem;
}

footer {
  display: flex;
  justify-content: end;
  border-top: 1px solid var(--line);
}

footer button {
  min-height: 2.3rem;
  border-color: transparent;
  font-size: 0.875rem;
}
</style>
