<script setup lang="ts">
import { LoaderCircle, Pause, Play, SkipBack, SkipForward } from "@lucide/vue";
import type { Track } from "../../shared/soundtrack/track";
import BeatmapVideo from "./BeatmapVideo.vue";

defineProps<{
  track: Track;
  playing: boolean;
  loading: boolean;
  position: number;
  duration: number;
  previous: boolean;
  next: boolean;
  video: { src: string; offsetMs: number } | null;
}>();
const emit = defineEmits<{ toggle: []; previous: []; next: []; seek: [seconds: number] }>();

function seek(event: Event) {
  if (event.target instanceof HTMLInputElement) emit("seek", event.target.valueAsNumber);
}

function time(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}
</script>

<template>
  <Teleport to="body">
    <section class="player-dock" aria-label="再生プレーヤー">
      <div class="dock-content">
        <div class="now">
          <img v-if="track.cover" :src="track.cover" alt="" width="56" height="40" />
          <div class="identity">
            <a :href="`https://osu.ppy.sh/beatmapsets/${track.id}`" :title="track.title">{{
              track.title
            }}</a>
            <span :title="track.artist">{{ track.artist }}</span>
          </div>
          <BeatmapVideo
            v-if="video"
            :key="video.src"
            :src="video.src"
            :offset-ms="video.offsetMs"
            :position="position"
            :playing="playing"
          />
        </div>
        <div class="transport">
          <button type="button" :disabled="!previous" aria-label="前の曲" @click="emit('previous')">
            <SkipBack :size="17" :stroke-width="1.8" />
          </button>
          <button
            class="toggle"
            type="button"
            :aria-label="loading ? '読み込み中・一時停止' : playing ? '一時停止' : '再生'"
            :aria-busy="loading"
            @click="emit('toggle')"
          >
            <LoaderCircle v-if="loading" class="spinner" :size="19" :stroke-width="1.8" />
            <Pause v-else-if="playing" :size="18" :stroke-width="1.8" />
            <Play v-else :size="18" :stroke-width="1.8" />
          </button>
          <button type="button" :disabled="!next" aria-label="次の曲" @click="emit('next')">
            <SkipForward :size="17" :stroke-width="1.8" />
          </button>
          <input
            type="range"
            min="0"
            :max="duration"
            step="0.1"
            :value="position"
            :disabled="!duration"
            aria-label="再生位置"
            @input="seek"
          />
          <span class="time">{{ time(position) }} / {{ time(duration) }}</span>
        </div>
      </div>
    </section>
  </Teleport>
</template>

<style scoped>
:global(body:has(.player-dock)) {
  padding-bottom: calc(9.75rem + env(safe-area-inset-bottom));
}

.player-dock {
  position: fixed;
  inset: auto max(0.75rem, env(safe-area-inset-right)) max(0.65rem, env(safe-area-inset-bottom))
    max(0.75rem, env(safe-area-inset-left));
  z-index: 10;
  max-width: 60rem;
  margin-inline: auto;
  padding: 0.6rem 0.8rem;
  border: 1px solid #49434d;
  border-radius: var(--radius-surface);
  background: #211e24;
  color: #fff;
  box-shadow:
    0 3px 7px #23202730,
    0 17px 38px #23202744;
}

.player-dock :is(button, a):focus-visible {
  background: #4b3d50;
}

.player-dock input:focus-visible {
  border-color: #d99fc0;
}

.dock-content,
.now,
.transport {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}

.dock-content {
  gap: 1.25rem;
}

.now {
  flex: 2 1 0;
}
.now img {
  flex: none;
  object-fit: cover;
  border-radius: 0.55rem;
}
.identity {
  flex: 1;
  min-width: 0;
}
.identity a,
.identity span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.identity a {
  color: #fff;
}
.identity span,
.time {
  color: #d5cbd8;
  font-size: 0.8rem;
}
.transport {
  flex: 3 1 0;
}
.transport button {
  display: grid;
  place-items: center;
  min-width: 2.75rem;
  padding: 0;
  border-color: transparent;
  background: transparent;
  color: inherit;
}
.transport .toggle {
  border-radius: 50%;
  background: #fff;
  color: #211e24;
}
.player-dock .transport button:not(:disabled):hover {
  background: #4b3d50;
}
.player-dock .transport .toggle:not(:disabled):is(:hover, :focus-visible) {
  background: #ebdfed;
  color: #211e24;
}
.spinner {
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(1turn);
  }
}

@media (prefers-reduced-motion: reduce) {
  .spinner {
    animation: none;
  }
}
.transport input {
  flex: 1;
  min-width: 2rem;
  padding: 0;
  accent-color: #ef90bf;
}
.time {
  flex: none;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 42rem) {
  .player-dock {
    padding-inline: 0.65rem;
  }
  .dock-content {
    display: grid;
    gap: 0.4rem;
  }
  .transport {
    gap: 0.25rem;
  }
}
</style>
