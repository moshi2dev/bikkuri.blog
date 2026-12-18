<script setup lang="ts">
import Button from "primevue/button";
import type { Timeline } from "../../lib/osuSoundtrack";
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
        <Button type="button" size="small" text @click="emit('seek', timeline.previewMs / 1000)">
          試聴開始 {{ time(timeline.previewMs) }}
        </Button>
      </li>
      <li v-for="(point, index) in timeline.bookmarksMs" :key="`bookmark-${index}`">
        <Button type="button" size="small" text @click="emit('seek', point / 1000)">
          ブックマーク {{ time(point) }}
        </Button>
      </li>
      <li v-for="(section, index) in timeline.kiai" :key="`kiai-${index}`">
        <Button type="button" size="small" text @click="emit('seek', section.startMs / 1000)">
          Kiai {{ time(section.startMs) }}–{{
            section.endMs === null ? "曲の終わり" : time(section.endMs)
          }}
        </Button>
      </li>
      <li v-for="(section, index) in timeline.breaks" :key="`break-${index}`">
        <Button type="button" size="small" text @click="emit('seek', section.startMs / 1000)">
          休憩 {{ time(section.startMs)
          }}{{ section.endMs === null ? "" : `–${time(section.endMs)}` }}
        </Button>
      </li>
    </ul>
  </details>
</template>
<style scoped>
.timeline {
  margin-block-start: 1rem;
  padding-block-start: 0.75rem;
  border-top: 1px solid var(--p-surface-300);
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
