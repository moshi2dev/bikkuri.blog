<script setup lang="ts">
import { Check, ChevronDown, RotateCw, Search, X } from "@lucide/vue";
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from "vue";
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

function positionPicker() {
  const anchor = trigger.value;
  const panel = dialog.value;
  if (!anchor || !panel?.open) return;
  const rect = anchor.getBoundingClientRect();
  const viewport = window.visualViewport;
  const top = viewport?.offsetTop ?? 0;
  const left = viewport?.offsetLeft ?? 0;
  const bottom = top + (viewport?.height ?? window.innerHeight);
  const right = left + (viewport?.width ?? window.innerWidth);
  const edge = 12;
  const gap = 8;
  const openAbove =
    rect.bottom + gap + panel.offsetHeight > bottom - edge &&
    rect.top - top >= panel.offsetHeight + gap + edge;
  const targetTop = openAbove ? rect.top - gap - panel.offsetHeight : rect.bottom + gap;
  panel.style.top = `${Math.max(top + edge, Math.min(targetTop, bottom - panel.offsetHeight - edge))}px`;
  panel.style.left = `${Math.max(left + edge, Math.min(rect.right - panel.offsetWidth, right - panel.offsetWidth - edge))}px`;
}

async function open() {
  query.value = "";
  dialog.value?.showModal();
  opened.value = true;
  window.addEventListener("resize", positionPicker);
  window.visualViewport?.addEventListener("resize", positionPicker);
  await nextTick();
  active.value = Math.max(
    0,
    options.value.findIndex(({ slug }) => slug === model.value),
  );
  positionPicker();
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
  stopTracking();
  opened.value = false;
  trigger.value?.focus();
}

function stopTracking() {
  window.removeEventListener("resize", positionPicker);
  window.visualViewport?.removeEventListener("resize", positionPicker);
}

onBeforeUnmount(stopTracking);

watch(options, () => {
  active.value = 0;
  void nextTick(positionPicker);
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
    <span>{{ selected?.displayName ?? "モデルを選択" }}</span>
    <ChevronDown :size="15" :stroke-width="1.75" />
  </button>
  <dialog
    ref="dialog"
    class="model-picker"
    aria-label="モデルを選択"
    @close="close"
    @click.self="dialog?.close()"
  >
    <div class="picker-content">
      <div class="search-row">
        <Search :size="17" :stroke-width="1.75" />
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
        <button
          type="button"
          class="icon-button"
          aria-label="モデル一覧を更新"
          title="モデル一覧を更新"
          :disabled="loading"
          @click="emit('refresh')"
        >
          <RotateCw :size="16" :stroke-width="1.75" />
        </button>
        <button
          type="button"
          class="icon-button"
          aria-label="閉じる"
          title="閉じる"
          @click="dialog?.close()"
        >
          <X :size="17" :stroke-width="1.75" />
        </button>
      </div>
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
          <Check v-if="model === option.slug" :size="17" :stroke-width="2" />
        </li>
      </ul>
      <p v-if="!options.length" role="status">
        {{ loading ? "取得中…" : "該当するモデルがありません。" }}
      </p>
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
  background: var(--surface-muted);
}

.model-trigger:not(:disabled):hover,
.model-trigger:focus-visible {
  border-color: transparent;
  background: var(--surface-active);
}

.model-trigger:focus-visible {
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.model-trigger svg {
  flex: none;
}

.model-picker {
  position: fixed;
  inset: auto;
  width: min(22rem, calc(100vw - 1.5rem));
  max-height: calc(100dvh - 1.5rem);
  margin: 0;
  padding: 0.4rem;
  border: 1px solid var(--line);
  border-radius: var(--radius-surface);
  background: var(--surface);
  color: var(--ink);
  box-shadow: var(--elevation-popover);
}

.model-picker::backdrop {
  background: transparent;
}

.search-row {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.15rem 0.25rem 0.15rem 0.7rem;
  border-bottom: 1px solid var(--line);
  color: var(--ink-muted);
}

.model-search {
  flex: 1;
  min-width: 0;
  padding-inline: 0;
  border: 0;
  border-radius: 0;
  color: var(--ink);
}

.model-search:focus {
  outline: 0;
}

ul {
  max-height: min(46svh, 19rem);
  overflow: auto;
  margin: 0;
  padding: 0.35rem 0 0;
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
  background: var(--surface-muted);
}

p {
  margin: 0;
  padding: 0.5rem 0.8rem;
}

.icon-button {
  display: grid;
  place-items: center;
  flex: none;
  width: 2rem;
  min-height: 2rem;
  padding: 0;
  border-color: transparent;
}

.icon-button:not(:disabled):hover {
  border-color: transparent;
  background: var(--surface-muted);
}
</style>
