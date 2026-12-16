<script setup lang="ts">
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import BeatmapVideo from "./BeatmapVideo.vue";
import TrackTimeline from "./TrackTimeline.vue";
import { useIntro } from "./useIntro";

type Track = { id: number; title: string; artist: string; cover: string | null };
type Section = { startMs: number; endMs: number | null };
type Timeline = {
  previewMs: number | null;
  bookmarksMs: number[];
  kiai: Section[];
  breaks: Section[];
  videoStartMs: number | null;
};
type Media = {
  audioPath: string;
  audioType: string;
  videoPath: string | null;
  videoType: string | null;
  timeline: Timeline;
};
const props = defineProps<{ requestId: string; tracks: Track[] }>();
const audio = useTemplateRef<HTMLAudioElement>("audio");
const index = ref(0);
const position = ref(0);
const duration = ref(0);
const playing = ref(false);
const loading = ref(false);
const error = ref("");
const media = ref<Media>();
const current = computed(() => props.tracks[index.value]);
const timeline = computed(() => media.value?.timeline);
const videoUrl = computed(() =>
  media.value?.videoPath ? convertFileSrc(media.value.videoPath) : "",
);
let loadSerial = 0;
let introStarted = false;
const intro = useIntro(audio, timeline, duration, playing);

async function load(indexToLoad: number, play = false) {
  const track = props.tracks[indexToLoad];
  if (!track || loading.value) return;
  index.value = indexToLoad;
  loading.value = true;
  error.value = "";
  const serial = ++loadSerial;
  try {
    const loaded = await invoke<Media>("load_track_media", {
      requestId: props.requestId,
      id: track.id,
    });
    if (serial !== loadSerial) return;
    media.value = loaded;
    position.value = 0;
    if (audio.value) {
      audio.value.src = convertFileSrc(loaded.audioPath);
      audio.value.load();
      if (play) {
        intro.resume();
        await audio.value.play();
      }
    }
    updateSession();
  } catch {
    if (serial === loadSerial)
      error.value = "自動再生できませんでした。再生ボタンを押してください。";
  } finally {
    if (serial === loadSerial) loading.value = false;
  }
}

function toggle() {
  const element = audio.value;
  if (!element) return;
  if (element.paused) {
    intro.resume();
    void element
      .play()
      .then(() => {
        playing.value = true;
      })
      .catch(() => {
        error.value = "再生できませんでした。";
      });
  } else {
    element.pause();
    playing.value = false;
  }
}
function seek(seconds: number) {
  if (audio.value && Number.isFinite(seconds)) {
    intro.cancel();
    audio.value.currentTime = Math.max(0, Math.min(duration.value, seconds));
  }
}
function updatePosition(event: Event) {
  position.value = (event.currentTarget as HTMLAudioElement).currentTime;
}
function updateDuration(event: Event) {
  duration.value = (event.currentTarget as HTMLAudioElement).duration || 0;
}
function previous() {
  if (index.value > 0) void load(index.value - 1, true);
}
function next() {
  if (index.value + 1 < props.tracks.length) void load(index.value + 1, true);
}
function seekBy(offset: number) {
  seek(position.value + offset);
}
function updateSession() {
  if (!("mediaSession" in navigator) || !current.value) return;
  if (typeof MediaMetadata === "function") {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.value.title,
      artist: current.value.artist,
      artwork: current.value.cover ? [{ src: current.value.cover }] : [],
    });
  }
  const actions: [MediaSessionAction, MediaSessionActionHandler | null][] = [
    ["play", toggle],
    ["pause", () => audio.value?.pause()],
    ["previoustrack", index.value > 0 ? previous : null],
    ["nexttrack", index.value + 1 < props.tracks.length ? next : null],
    ["seekbackward", ({ seekOffset }) => seekBy(-(seekOffset ?? 10))],
    ["seekforward", ({ seekOffset }) => seekBy(seekOffset ?? 10)],
    [
      "seekto",
      ({ seekTime }) => {
        if (seekTime !== undefined) seek(seekTime);
      },
    ],
  ];
  for (const [action, handler] of actions) {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === "NotSupportedError")) throw cause;
    }
  }
  updatePlaybackState();
}
function updatePlaybackState() {
  if (!("mediaSession" in navigator)) return;
  navigator.mediaSession.playbackState = playing.value ? "playing" : "paused";
  if (typeof navigator.mediaSession.setPositionState !== "function") return;
  if (duration.value > 0 && Number.isFinite(position.value)) {
    navigator.mediaSession.setPositionState({
      duration: duration.value,
      position: Math.min(position.value, duration.value),
    });
  } else {
    navigator.mediaSession.setPositionState();
  }
}
async function start() {
  if (!props.tracks.length) return;
  index.value = 0;
  media.value = undefined;
  position.value = 0;
  if (!introStarted) {
    introStarted = true;
    intro.prepare();
  }
  await load(0, true);
}
onMounted(() => {
  void start();
});
watch(
  () => props.tracks,
  () => {
    void start();
  },
  { deep: true },
);
watch([playing, position, duration], updatePlaybackState);
onBeforeUnmount(() => {
  loadSerial++;
  intro.cancel();
  audio.value?.pause();
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = "none";
    navigator.mediaSession.setPositionState?.();
    for (const action of ["play", "pause", "previoustrack", "nexttrack"] as MediaSessionAction[]) {
      try {
        navigator.mediaSession.setActionHandler(action, null);
      } catch {
        /* unsupported action */
      }
    }
  }
});
</script>
<template>
  <section class="player" aria-label="再生プレーヤー">
    <audio
      ref="audio"
      preload="metadata"
      @timeupdate="updatePosition"
      @durationchange="updateDuration"
      @play="playing = true"
      @pause="playing = false"
      @seeked="intro.fadeIn"
      @ended="index + 1 < tracks.length ? next() : undefined"
    />
    <div class="current" v-if="current">
      <img v-if="current.cover" :src="current.cover" alt="" width="52" height="40" />
      <div class="identity">
        <a
          :href="`https://osu.ppy.sh/beatmapsets/${current.id}`"
          target="_blank"
          rel="noreferrer"
          >{{ current.title }}</a
        ><span>{{ current.artist }}</span>
      </div>
      <BeatmapVideo
        v-if="videoUrl && media?.timeline.videoStartMs !== null"
        :src="videoUrl"
        :offset-ms="media?.timeline.videoStartMs ?? 0"
        :position="position"
        :playing="playing"
      />
    </div>
    <div class="transport">
      <button type="button" :disabled="index === 0" aria-label="前の曲" @click="previous">
        |◀
      </button>
      <button
        class="toggle"
        type="button"
        :disabled="loading && !media"
        :aria-busy="loading"
        :aria-label="loading ? '読み込み中' : playing ? '一時停止' : '再生'"
        @click="media ? toggle() : load(index, true)"
      >
        {{ loading ? "…" : playing ? "Ⅱ" : "▶" }}
      </button>
      <button
        type="button"
        :disabled="index + 1 >= tracks.length"
        aria-label="次の曲"
        @click="next"
      >
        ▶|
      </button>
      <input
        type="range"
        min="0"
        :max="duration"
        step="0.1"
        :value="position"
        :disabled="!duration"
        aria-label="再生位置"
        @input="seek(($event.target as HTMLInputElement).valueAsNumber)"
      />
      <span
        >{{ Math.floor(position / 60) }}:{{ String(Math.floor(position % 60)).padStart(2, "0") }} /
        {{ Math.floor(duration / 60) }}:{{
          String(Math.floor(duration % 60)).padStart(2, "0")
        }}</span
      >
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <TrackTimeline v-if="media" :timeline="media.timeline" @seek="seek" />
    <p class="track-index">{{ index + 1 }} / {{ tracks.length }}</p>
  </section>
</template>
<style scoped>
.player {
  position: fixed;
  inset: auto max(0.75rem, env(safe-area-inset-right)) max(0.65rem, env(safe-area-inset-bottom))
    max(0.75rem, env(safe-area-inset-left));
  z-index: 10;
  max-width: 60rem;
  margin-inline: auto;
  padding: 0.65rem 0.8rem;
  border: 1px solid #49434d;
  border-radius: var(--radius-surface);
  background: #211e24;
  color: white;
  box-shadow:
    0 3px 7px #23202730,
    0 17px 38px #23202744;
}
.current,
.transport {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}
.current img {
  flex: none;
  object-fit: cover;
  border-radius: 0.45rem;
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
  color: white;
}
.identity span {
  color: #d5cbd8;
  font-size: 0.8rem;
}
.transport {
  gap: 0.35rem;
  margin-top: 0.45rem;
}
.transport button {
  display: grid;
  place-items: center;
  width: 2.5rem;
  min-height: 2.5rem;
  padding: 0;
  border-color: transparent;
  background: transparent;
  color: inherit;
}
.transport .toggle {
  border-radius: 50%;
  background: white;
  color: #211e24;
}
.transport input {
  flex: 1;
  min-width: 2rem;
  padding: 0;
  accent-color: #ef90bf;
}
.transport span {
  flex: none;
  color: #d5cbd8;
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}
.track-index {
  margin: 0.2rem 0 0;
  text-align: right;
  color: #d5cbd8;
  font-size: 0.75rem;
}
:global(body:has(.player)) {
  padding-bottom: calc(10rem + env(safe-area-inset-bottom));
}
@media (max-width: 42rem) {
  .player {
    padding-inline: 0.55rem;
  }
  .transport {
    gap: 0.2rem;
  }
}
</style>
