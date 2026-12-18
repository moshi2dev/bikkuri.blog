<script setup lang="ts">
import { AudioLines, ListMusic, Music2 } from "@lucide/vue";
import Avatar from "primevue/avatar";
import Badge from "primevue/badge";
import Listbox from "primevue/listbox";
import { computed } from "vue";
import type { Track } from "../../lib/osuSoundtrack";

const props = defineProps<{ tracks: Track[]; current: number; playing: boolean }>();
const emit = defineEmits<{ choose: [index: number] }>();
const options = computed(() => props.tracks.map((track, index) => ({ ...track, index })));
</script>

<template>
  <div class="queue-heading">
    <ListMusic :size="17" aria-hidden="true" />
    <strong>プレイリスト</strong>
    <Badge :value="tracks.length" severity="secondary" />
  </div>
  <Listbox
    :model-value="current"
    :options="options"
    option-value="index"
    option-label="title"
    aria-label="再生する曲"
    empty-message="曲がありません"
    scroll-height="min(38dvh, 19rem)"
    :pt="{ root: { style: { border: 0, boxShadow: 'none' } } }"
    @update:model-value="(value) => typeof value === 'number' && emit('choose', value)"
  >
    <template #option="{ option }">
      <div class="queue-row">
        <Avatar :image="option.cover ?? undefined" aria-hidden="true">
          <template v-if="!option.cover" #icon><Music2 :size="17" /></template>
        </Avatar>
        <span class="queue-track">
          <strong>{{ option.title }}</strong>
          <small>{{ option.artist }}</small>
        </span>
        <AudioLines v-if="option.index === current && playing" :size="17" aria-hidden="true" />
        <small v-else aria-hidden="true">{{ option.index + 1 }}</small>
      </div>
    </template>
  </Listbox>
</template>

<style scoped>
.queue-heading {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.65rem 0.75rem;
  border-bottom: 1px solid var(--p-surface-200);
}
.queue-heading strong {
  flex: 1;
}
.queue-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
}
.queue-track {
  display: grid;
}
.queue-track > * {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.queue-row small {
  color: var(--p-text-muted-color);
}
</style>
