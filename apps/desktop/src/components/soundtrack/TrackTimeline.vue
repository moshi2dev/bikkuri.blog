<script setup lang="ts">
type Section = { startMs: number; endMs: number | null };
type Timeline = {
  previewMs: number | null;
  bookmarksMs: number[];
  kiai: Section[];
  breaks: Section[];
};
defineProps<{ timeline: Timeline }>();
const emit = defineEmits<{ seek: [seconds: number] }>();
function time(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(Math.abs(seconds % 60)).padStart(2, "0")}`;
}
</script>
<template>
  <details class="timeline">
    <summary>譜面の区間</summary>
    <ul>
      <li v-if="timeline.previewMs !== null">
        <button type="button" @click="emit('seek', timeline.previewMs / 1000)">
          試聴開始 {{ time(timeline.previewMs) }}
        </button>
      </li>
      <li v-for="(point, index) in timeline.bookmarksMs" :key="`bookmark-${index}`">
        <button type="button" @click="emit('seek', point / 1000)">
          ブックマーク {{ time(point) }}
        </button>
      </li>
      <li v-for="(section, index) in timeline.kiai" :key="`kiai-${index}`">
        <button type="button" @click="emit('seek', section.startMs / 1000)">
          Kiai {{ time(section.startMs) }}–{{
            section.endMs === null ? "曲の終わり" : time(section.endMs)
          }}
        </button>
      </li>
      <li v-for="(section, index) in timeline.breaks" :key="`break-${index}`">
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
