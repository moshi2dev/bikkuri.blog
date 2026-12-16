<script setup lang="ts">
import AppButton from "./AppButton.vue";
import { Check, ChevronDown, RotateCw, Search, X } from "@lucide/vue";
import { computed, ref, useId, useTemplateRef, watch } from "vue";
import { useDropdownPosition } from "../lib/useDropdownPosition";
import type { Model } from "../lib/chatgpt";

const props = defineProps<{ models: Model[]; loading: boolean; disabled: boolean }>();
const emit = defineEmits<{ refresh: [] }>();
const model = defineModel<string>({ required: true });
const dialog = useTemplateRef<HTMLDialogElement>("dialog");
const trigger = useTemplateRef<InstanceType<typeof AppButton>>("trigger");
const id = useId();
const query = ref("");
const active = ref(0);
const opened = ref(false);
useDropdownPosition(opened, dialog, () => trigger.value?.element);
const selected = computed(() => props.models.find(({ slug }) => slug === model.value));
const options = computed(() => {
  const filter = query.value.trim().toLowerCase();
  return props.models.filter(({ displayName }) => displayName.toLowerCase().includes(filter));
});

function open() {
  query.value = "";
  dialog.value?.showModal();
  opened.value = true;
}

watch(
  [opened, options],
  ([visible, items]) => {
    if (!visible) return;
    active.value = Math.max(
      0,
      items.findIndex((item) => item.slug === model.value),
    );
    revealActive();
  },
  { flush: "post" },
);

function revealActive() {
  document.getElementById(`${id}-${active.value}`)?.scrollIntoView({ block: "nearest" });
}

function choose(option: Model) {
  model.value = option.slug;
  dialog.value?.close();
}

function navigate(event: KeyboardEvent) {
  if (event.isComposing || !["Enter", "ArrowUp", "ArrowDown"].includes(event.key)) return;
  event.preventDefault();
  const items = options.value;
  if (!items.length) return;
  if (event.key === "Enter") return choose(items[active.value]);
  const step = event.key === "ArrowDown" ? 1 : -1;
  active.value = Math.max(0, Math.min(items.length - 1, active.value + step));
  revealActive();
}
</script>

<template>
  <AppButton
    ref="trigger"
    variant="pill"
    :aria-label="selected ? `モデルを選択、現在は${selected.displayName}` : 'モデルを選択'"
    aria-haspopup="dialog"
    :aria-expanded="opened"
    :disabled="disabled"
    @click="open"
  >
    <span>{{ selected?.displayName ?? "モデルを選択" }}</span>
    <ChevronDown />
  </AppButton>
  <dialog
    ref="dialog"
    class="popup dropdown"
    aria-label="モデルを選択"
    @close="opened = false"
    @click.self="dialog?.close()"
  >
    <div>
      <div class="search-row">
        <Search />
        <input
          autofocus
          v-model="query"
          type="search"
          role="combobox"
          aria-label="モデルを検索"
          aria-autocomplete="list"
          :aria-expanded="opened"
          :aria-controls="id"
          :aria-activedescendant="options[active] ? `${id}-${active}` : undefined"
          placeholder="モデルを検索"
          @keydown="navigate"
        />
        <AppButton
          :icon="RotateCw"
          label="モデル一覧を更新"
          :disabled="loading"
          @click="emit('refresh')"
        />
        <AppButton :icon="X" label="閉じる" @click="dialog?.close()" />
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
          <Check v-if="model === option.slug" />
        </li>
      </ul>
      <p v-if="!options.length" role="status">
        {{ loading ? "取得中…" : "該当するモデルがありません。" }}
      </p>
    </div>
  </dialog>
</template>
