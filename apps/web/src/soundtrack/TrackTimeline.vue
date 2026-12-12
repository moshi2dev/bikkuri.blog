<script setup lang="ts">
import type { Timeline } from "../../shared/soundtrack/timeline";

defineProps<{ timelines: Timeline[] }>();
const selected = defineModel<Timeline>("selected");
const emit = defineEmits<{ seek: [seconds: number] }>();

function time(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(Math.abs(seconds % 60)).padStart(2, "0")}`;
}
</script>

<template>
  <details v-if="timelines.length && selected" class="timeline">
    <summary>譜面の区間</summary>
    <label>
      難易度
      <select v-model="selected">
        <option v-for="item in timelines" :key="item.filename" :value="item">
          {{ item.difficulty ?? item.filename }}
        </option>
      </select>
    </label>
    <ul>
      <li v-if="selected.previewMs !== null">
        <button type="button" @click="emit('seek', selected.previewMs / 1000)">
          試聴開始 {{ time(selected.previewMs) }}
        </button>
      </li>
      <li v-for="(point, index) in selected.bookmarksMs" :key="`bookmark-${index}`">
        <button type="button" @click="emit('seek', point / 1000)">
          ブックマーク {{ time(point) }}
        </button>
      </li>
      <li v-for="(section, index) in selected.kiai" :key="`kiai-${index}`">
        <button type="button" @click="emit('seek', section.startMs / 1000)">
          Kiai {{ time(section.startMs) }}–{{
            section.endMs === null ? "曲の終わり" : time(section.endMs)
          }}
        </button>
      </li>
      <li v-for="(section, index) in selected.breaks" :key="`break-${index}`">
        <button type="button" @click="emit('seek', section.startMs / 1000)">
          休憩 {{ time(section.startMs)
          }}{{ section.endMs === null ? "" : `–${time(section.endMs)}` }}
        </button>
      </li>
    </ul>
  </details>
</template>

<style scoped>
.timeline {
  margin-block-start: 1rem;
  padding-block-start: 0.75rem;
  border-top: 1px solid var(--line);
}
summary {
  cursor: pointer;
  margin-block-end: 0.75rem;
}
ul {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  padding: 0;
  list-style: none;
}
</style>
