<script setup lang="ts">
import { useTemplateRef } from "vue";
import FixedPlayer from "./FixedPlayer.vue";
import TrackTimeline from "./TrackTimeline.vue";
import { usePlayback } from "./use-playback";
import { useTrackTimeline } from "./use-track-timeline";

const player = useTemplateRef<HTMLAudioElement>("player");
const {
  articleId,
  playlist,
  index,
  track,
  pending,
  playing,
  audioLoading,
  position,
  duration,
  error,
  prepare,
  select,
  stop,
  choose,
  seek,
  toggle,
  syncTime,
  markBuffering,
  setPlaying,
  ended,
  playbackError,
} = usePlayback(player);
const { timelineError, timelines, timeline, video } = useTrackTimeline(articleId, track);

defineExpose({ prepare, select, stop });
</script>

<template>
  <section class="playlist" aria-labelledby="soundtrack-heading">
    <h2 id="soundtrack-heading">プレイリスト</h2>
    <p v-if="pending" role="status">osu!の譜面を検索して選曲中…</p>
    <template v-if="track">
      <FixedPlayer
        :track="track"
        :playing="playing"
        :loading="audioLoading"
        :position="position"
        :duration="duration"
        :previous="index > 0"
        :next="index + 1 < playlist.length"
        :video="video"
        @previous="choose(index - 1)"
        @next="choose(index + 1)"
        @toggle="toggle"
        @seek="seek"
      />
      <ol class="tracks">
        <li v-for="(item, offset) in playlist" :key="item.id">
          <button type="button" :aria-pressed="offset === index" @click="choose(offset)">
            <span class="track-number" aria-hidden="true">{{ offset + 1 }}</span>
            <img v-if="item.cover" :src="item.cover" alt="" width="54" height="36" loading="lazy" />
            <span>{{ item.title }}<small>{{ item.artist }}</small></span>
            <small v-if="item.maxPp !== null" class="pp" title="osu!standard・MODなしの最大計算値">
              {{ item.maxPp }} pp
            </small>
          </button>
        </li>
      </ol>
      <TrackTimeline v-model:selected="timeline" :timelines="timelines" @seek="seek" />
      <p v-if="timelineError" role="alert">{{ timelineError }}</p>
    </template>
    <audio
      ref="player"
      preload="none"
      @loadstart="markBuffering"
      @waiting="markBuffering"
      @stalled="markBuffering"
      @playing="setPlaying(true)"
      @pause="setPlaying(false)"
      @timeupdate="syncTime"
      @loadedmetadata="syncTime"
      @ended="ended"
      @error="playbackError"
    />
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.playlist {
  margin-block: 2rem 1rem;
  border-top: 1px solid var(--line);
}
.playlist h2 {
  font-size: 1.15rem;
}
.track-number {
  width: 1.6em;
  flex: none;
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}
.tracks small {
  display: block;
}
.tracks img {
  flex: none;
  object-fit: cover;
  border-radius: 0.4rem;
}
.pp {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.tracks {
  display: grid;
  padding: 0;
  list-style: none;
}
.tracks button {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 0.65rem;
  border: 0;
  border-bottom: 1px solid var(--line);
  border-radius: 0.6rem;
  background: transparent;
  text-align: start;
}
.tracks button[aria-pressed="true"] {
  box-shadow: inset 2px 0 var(--accent);
  background: #faf2f6;
}
.tracks .pp {
  margin-inline-start: auto;
}
</style>
