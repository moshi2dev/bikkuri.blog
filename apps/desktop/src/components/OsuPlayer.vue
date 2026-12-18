<script setup lang="ts">
import { convertFileSrc } from "@tauri-apps/api/core";
import { Music2, Pause, Play, RotateCcw, SkipBack, SkipForward } from "@lucide/vue";
import Card from "primevue/card";
import Popover from "primevue/popover";
import Select from "primevue/select";
import Slider from "primevue/slider";
import { computed, onMounted, onScopeDispose, ref, useTemplateRef, watch } from "vue";
import { osu, osuProfile } from "../lib/osu";
import { loadTrackMedia, selectPlaylist, type Track, type TrackMedia } from "../lib/osuSoundtrack";
import { useMediaSession } from "../lib/osuMediaSession";
import ActionBar from "./ActionBar.vue";
import AppLink from "./AppLink.vue";
import IconButton from "./IconButton.vue";
import BeatmapVideo from "./soundtrack/BeatmapVideo.vue";
import TrackTimeline from "./soundtrack/TrackTimeline.vue";

const props = defineProps<{ article: string; model: string }>();
const audio = useTemplateRef("audio");
const details = useTemplateRef<InstanceType<typeof Popover>>("details");
const profileReady = ref(false);
const enabled = computed(() => profileReady.value && !!osuProfile.value);
const playlist = ref<Track[]>([]);
const index = ref(0);
const track = computed(() => playlist.value[index.value]);
const media = ref<TrackMedia>();
const pending = ref(false);
const loading = ref(false);
const playing = ref(false);
const position = ref(0);
const duration = ref(0);
const error = ref("");
let requestId = "";
let operation = 0;
let disposed = false;

onMounted(async () => {
  if (!osu.available) return;
  try {
    await osu.getSession();
    if (!disposed) profileReady.value = true;
  } catch {
    profileReady.value = false;
  }
});

function stop() {
  operation++;
  audio.value?.pause();
  if (audio.value) {
    audio.value.removeAttribute("src");
    audio.value.load();
  }
  pending.value = false;
  loading.value = false;
  playing.value = false;
  position.value = 0;
  duration.value = 0;
  media.value = undefined;
}

onScopeDispose(() => {
  disposed = true;
  stop();
});

function describeError(cause: unknown) {
  switch (cause) {
    case "OSU_SIGN_IN_REQUIRED":
      return "osu!にログインしてください。";
    case "NO_TRACKS_FOUND":
    case "INVALID_PLAYLIST":
      return "記事に合う曲を選べませんでした。";
    case "BEATMAP_DOWNLOAD_FAILED":
      return "譜面をダウンロードできませんでした。";
    case "BEATMAP_TOO_LARGE":
    case "MEDIA_TOO_LARGE":
      return "譜面のデータが大きすぎて再生できません。";
    default:
      return "選曲または音源の読み込みに失敗しました。";
  }
}

async function prepare() {
  if (!enabled.value || pending.value || loading.value) return;
  stop();
  playlist.value = [];
  error.value = "";
  pending.value = true;
  const current = operation;
  requestId = crypto.randomUUID();
  try {
    const tracks = await selectPlaylist(requestId, props.model, props.article);
    if (current !== operation) return;
    playlist.value = tracks;
    void choose(0);
  } catch (cause) {
    if (current === operation) error.value = describeError(cause);
  } finally {
    if (current === operation) pending.value = false;
  }
}

watch(enabled, (allowed) => {
  if (allowed) void prepare();
  else {
    stop();
    playlist.value = [];
  }
});

async function play() {
  const player = audio.value;
  if (!player) return;
  const current = operation;
  error.value = "";
  try {
    await player.play();
  } catch (cause) {
    if (current !== operation) return;
    if (cause instanceof DOMException && cause.name === "AbortError") return;
    error.value =
      cause instanceof DOMException && cause.name === "NotAllowedError"
        ? "自動再生できませんでした。再生ボタンを押してください。"
        : "この曲を再生できませんでした。";
  }
}

async function choose(next: number) {
  const target = playlist.value[next];
  if (!target || !enabled.value) return;
  stop();
  const current = operation;
  index.value = next;
  error.value = "";
  loading.value = true;
  try {
    const result = await loadTrackMedia(requestId, target.id);
    if (current !== operation || !audio.value) return;
    media.value = result;
    audio.value.src = convertFileSrc(result.audioPath);
    await play();
  } catch (cause) {
    if (current === operation) error.value = describeError(cause);
  } finally {
    if (current === operation) loading.value = false;
  }
}

function toggle() {
  if (playing.value) audio.value?.pause();
  else if (media.value) void play();
  else void choose(index.value);
}

function syncTime() {
  if (!audio.value) return;
  position.value = audio.value.currentTime;
  duration.value = Number.isFinite(audio.value.duration) ? audio.value.duration : 0;
}

function seek(seconds: number) {
  if (audio.value && duration.value)
    audio.value.currentTime = Math.max(0, Math.min(seconds, duration.value));
}

function time(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function retry() {
  if (track.value && !media.value) void choose(index.value);
  else void prepare();
}

useMediaSession({
  track,
  playlist,
  index,
  playing,
  duration,
  position,
  choose,
  seek,
  play,
  pause: () => audio.value?.pause(),
});
</script>

<template>
  <div v-if="enabled" class="osu-player">
    <audio
      ref="audio"
      preload="metadata"
      @loadedmetadata="syncTime"
      @timeupdate="syncTime"
      @play="playing = true"
      @pause="playing = false"
      @ended="
        playing = false;
        choose(index + 1);
      "
    />
    <Card class="player-card">
      <template #content>
        <ActionBar>
          <IconButton :icon="Music2" label="osu!プレイリスト" @click="details?.toggle($event)" />
          <span v-if="pending" role="status">記事に合う曲を選曲中…</span>
          <template v-else-if="track">
            <img
              v-if="track.cover"
              :src="track.cover"
              alt=""
              width="42"
              height="32"
              class="cover"
            />
            <div class="track">
              <AppLink
                :href="`https://osu.ppy.sh/beatmapsets/${track.id}`"
                target="_blank"
                rel="noopener noreferrer"
                severity="secondary"
                text
              >
                {{ track.title }}
              </AppLink>
              <small>{{ track.artist }}</small>
            </div>
            <BeatmapVideo
              v-if="media?.videoPath"
              :key="media.videoPath"
              :src="convertFileSrc(media.videoPath)"
              :offset-ms="media.timeline.videoStartMs ?? 0"
              :position="position"
              :playing="playing"
            />
          </template>
          <template #end>
            <IconButton
              :icon="SkipBack"
              label="前の曲"
              :disabled="index === 0"
              @click="choose(index - 1)"
            />
            <IconButton
              :icon="playing ? Pause : Play"
              :label="playing ? '一時停止' : '再生'"
              :disabled="!track || loading"
              primary
              @click="toggle"
            />
            <IconButton
              :icon="SkipForward"
              label="次の曲"
              :disabled="index + 1 >= playlist.length"
              @click="choose(index + 1)"
            />
          </template>
        </ActionBar>
        <div v-if="track" class="position">
          <Slider
            :model-value="position"
            :max="duration || 1"
            :step="0.1"
            :disabled="!duration"
            aria-label="再生位置"
            @update:model-value="(value) => typeof value === 'number' && seek(value)"
          />
          <small>{{ time(position) }} / {{ time(duration) }}</small>
        </div>
        <ActionBar v-if="error">
          <p role="alert">{{ error }}</p>
          <template #end
            ><IconButton v-if="!media" :icon="RotateCcw" label="再試行" @click="retry"
          /></template>
        </ActionBar>
      </template>
    </Card>
    <Popover ref="details" aria-label="osu!プレイリスト" class="osu-panel">
      <Select
        v-if="playlist.length"
        :model-value="index"
        :options="playlist.map((item, position) => ({ ...item, position }))"
        option-label="title"
        option-value="position"
        aria-label="再生する曲"
        fluid
        @update:model-value="choose"
      />
      <TrackTimeline v-if="media" :timeline="media.timeline" @seek="seek" />
    </Popover>
  </div>
</template>

<style scoped>
.osu-player {
  position: fixed;
  z-index: 3;
  inset-inline-start: 1rem;
  bottom: max(1rem, env(safe-area-inset-bottom));
  width: min(29rem, calc(100vw - 2rem));
  pointer-events: none;
}
.player-card {
  pointer-events: auto;
}
.osu-panel {
  width: min(26rem, calc(100vw - 2rem));
}
.track {
  display: grid;
  min-width: 0;
}
.track small {
  padding-inline: 0.5rem;
}
.cover {
  border-radius: 0.4rem;
  object-fit: cover;
}
.position {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.75rem;
  margin: 0.7rem 0.5rem 0.25rem;
}
</style>
