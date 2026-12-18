<script setup lang="ts">
import { AudioLines, ListMusic, Music2, Waypoints } from "@lucide/vue";
import Avatar from "primevue/avatar";
import Listbox from "primevue/listbox";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import TabPanel from "primevue/tabpanel";
import TabPanels from "primevue/tabpanels";
import Tabs from "primevue/tabs";
import { computed } from "vue";
import type { Timeline, Track } from "../../lib/osuSoundtrack";
import BeatmapVideo from "./BeatmapVideo.vue";
import TrackTimeline from "./TrackTimeline.vue";

const props = defineProps<{
  tracks: Track[];
  current: number;
  playing: boolean;
  position: number;
  timeline?: Timeline;
  videoUrl?: string;
}>();
const emit = defineEmits<{ choose: [index: number]; seek: [seconds: number] }>();
const options = computed(() => props.tracks.map((track, index) => ({ ...track, index })));
</script>

<template>
  <Tabs value="playlist">
    <TabList>
      <Tab value="playlist"><ListMusic :size="16" />プレイリスト</Tab>
      <Tab value="timeline" :disabled="!timeline"><Waypoints :size="16" />譜面の区間</Tab>
    </TabList>
    <TabPanels>
      <TabPanel value="playlist">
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
              <AudioLines
                v-if="option.index === current && playing"
                :size="17"
                aria-hidden="true"
              />
              <small v-else aria-hidden="true">{{ option.index + 1 }}</small>
            </div>
          </template>
        </Listbox>
      </TabPanel>
      <TabPanel value="timeline">
        <BeatmapVideo
          v-if="videoUrl && timeline"
          :key="videoUrl"
          :src="videoUrl"
          :offset-ms="timeline.videoStartMs ?? 0"
          :position="position"
          :playing="playing"
        />
        <TrackTimeline v-if="timeline" :timeline="timeline" @seek="emit('seek', $event)" />
      </TabPanel>
    </TabPanels>
  </Tabs>
</template>

<style scoped>
:deep(.p-tabpanels) {
  max-height: min(50dvh, 23rem);
  overflow: auto;
}
:deep(.p-tab) {
  gap: 0.45rem;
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
