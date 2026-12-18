<script setup lang="ts">
import { convertFileSrc } from "@tauri-apps/api/core";
import {
  ListMusic,
  LoaderCircle,
  Music2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "@lucide/vue";
import Avatar from "primevue/avatar";
import Popover from "primevue/popover";
import Slider from "primevue/slider";
import Toolbar from "primevue/toolbar";
import { computed, onMounted, onScopeDispose, ref, useTemplateRef, watch } from "vue";
import { osu, osuProfile } from "../lib/osu";
import { loadTrackAudio, selectPlaylist, type Track } from "../lib/osuSoundtrack";
import { useMediaSession } from "../lib/osuMediaSession";
import AppLink from "./AppLink.vue";
import IconButton from "./IconButton.vue";
import PlayerPlaylist from "./soundtrack/PlayerPlaylist.vue";

const props = defineProps<{ article: string; model: string }>();
const audio = useTemplateRef("audio");
const details = useTemplateRef<InstanceType<typeof Popover>>("details");
const volumePanel = useTemplateRef<InstanceType<typeof Popover>>("volumePanel");
const volumeKey = "bikkuri.osu.volume";
const savedVolume = Number(localStorage.getItem(volumeKey) ?? "100");
const volume = ref(Number.isFinite(savedVolume) ? Math.min(100, Math.max(0, savedVolume)) : 100);
const profileReady = ref(false);
const enabled = computed(() => profileReady.value && !!osuProfile.value);
const playlist = ref<Track[]>([]);
const index = ref(0);
const track = computed(() => playlist.value[index.value]);
const audioPath = ref("");
const pending = ref(false);
const loading = ref(false);
const busy = computed(() => pending.value || loading.value);
const playing = ref(false);
const position = ref(0);
const duration = ref(0);
const error = ref("");
let requestId = "";
let operation = 0;
let disposed = false;

watch([audio, volume], ([player, value]) => {
  if (player) player.volume = value / 100;
});

function setVolume(value: number | number[]) {
  if (typeof value !== "number") return;
  volume.value = value;
  localStorage.setItem(volumeKey, String(value));
}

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
  audioPath.value = "";
}

onScopeDispose(() => {
  disposed = true;
  unbindVolumeDismiss();
  stop();
});

function dismissVolume(event: PointerEvent) {
  const target = event.target;
  if (target instanceof Element && target.closest(".volume-trigger, .volume-panel")) return;
  volumePanel.value?.hide();
}

function bindVolumeDismiss() {
  document.addEventListener("pointerdown", dismissVolume, true);
}

function unbindVolumeDismiss() {
  document.removeEventListener("pointerdown", dismissVolume, true);
}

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
    const result = await loadTrackAudio(requestId, target.id);
    if (current !== operation || !audio.value) return;
    audioPath.value = result;
    audio.value.src = convertFileSrc(result);
    await play();
  } catch (cause) {
    if (current === operation) error.value = describeError(cause);
  } finally {
    if (current === operation) loading.value = false;
  }
}

function toggle() {
  if (playing.value) audio.value?.pause();
  else if (audioPath.value) void play();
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
  if (track.value && !audioPath.value) void choose(index.value);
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
    <Toolbar class="player-bar" aria-label="osu!プレイヤー">
      <template #start>
        <Avatar :image="track?.cover ?? undefined" aria-hidden="true">
          <template v-if="!track?.cover" #icon><Music2 :size="18" /></template>
        </Avatar>
        <div class="track">
          <template v-if="track">
            <AppLink
              :href="`https://osu.ppy.sh/beatmapsets/${track.id}`"
              target="_blank"
              rel="noopener noreferrer"
              severity="secondary"
              text
              class="track-link"
            >
              <span class="truncate">{{ track.title }}</span>
            </AppLink>
            <small v-if="!error" class="truncate">{{ track.artist }}</small>
          </template>
          <small v-if="error" role="alert" class="truncate" :title="error">{{ error }}</small>
        </div>
        <IconButton v-if="error && !audioPath" :icon="RotateCcw" label="再試行" @click="retry" />
      </template>
      <template #center>
        <IconButton
          :icon="SkipBack"
          label="前の曲"
          :disabled="index === 0"
          @click="choose(index - 1)"
        />
        <IconButton
          :icon="busy ? LoaderCircle : playing ? Pause : Play"
          :label="busy ? (pending ? '選曲中' : '音源を読み込み中') : playing ? '一時停止' : '再生'"
          :disabled="!track || busy"
          :aria-busy="busy"
          :class="{ 'is-loading': busy }"
          @click="toggle"
        />
        <IconButton
          :icon="SkipForward"
          label="次の曲"
          :disabled="index + 1 >= playlist.length"
          @click="choose(index + 1)"
        />
      </template>
      <template #end>
        <div class="position">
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
        <IconButton
          :icon="volume > 0 ? Volume2 : VolumeX"
          label="音量調整"
          class="volume-trigger"
          @click="volumePanel?.toggle($event)"
        />
        <IconButton
          :icon="ListMusic"
          label="osu!プレイリスト"
          :disabled="!playlist.length"
          @click="details?.toggle($event)"
        />
      </template>
    </Toolbar>
    <Popover
      ref="volumePanel"
      class="volume-panel osu-popover"
      aria-label="音量調整"
      :pt="{ root: { style: { width: 'min(14rem, calc(100vw - 1.5rem))', borderRadius: '1rem' } } }"
      @show="bindVolumeDismiss"
      @hide="unbindVolumeDismiss"
    >
      <div class="volume-control">
        <Slider :model-value="volume" aria-label="音量" @update:model-value="setVolume" />
        <small>{{ volume }}%</small>
      </div>
    </Popover>
    <Popover
      ref="details"
      class="osu-popover"
      aria-label="osu!プレイリスト"
      :pt="{
        root: { style: { width: 'min(24rem, calc(100vw - 1.5rem))', borderRadius: '1rem' } },
        content: { style: { padding: '0.5rem' } },
      }"
    >
      <PlayerPlaylist :tracks="playlist" :current="index" :playing="playing" @choose="choose" />
    </Popover>
  </div>
</template>

<style>
.osu-player .player-bar,
.osu-popover.p-popover {
  scrollbar-color: hsl(333 40% 80%) transparent;
  /* https://github.com/ppy/osu-web/blob/master/resources/css/colors.less */
  --p-slider-background: hsl(333 10% 10%);
  --p-slider-range-background: hsl(333 100% 70%);
  --p-slider-handle-content-background: hsl(333 100% 70%);
  --p-slider-handle-content-hover-background: hsl(333 100% 70%);
  --p-popover-background: hsl(333 10% 30%);
  --p-popover-border-color: hsl(333 10% 10%);
  background: hsl(333 10% 30%);
  border-color: hsl(333 10% 10%);
  color: hsl(333 40% 100%);
}
.osu-popover.p-popover {
  --p-listbox-background: var(--p-popover-background);
  --p-listbox-color: hsl(333 40% 100%);
  --p-listbox-option-color: var(--p-listbox-color);
  --p-listbox-option-focus-color: var(--p-listbox-color);
  --p-listbox-option-focus-background: hsl(333 10% 25%);
  --p-listbox-option-selected-color: hsl(333 100% 70%);
  --p-listbox-option-selected-focus-color: var(--p-listbox-option-selected-color);
  --p-listbox-option-selected-background: hsl(333 10% 20%);
  --p-listbox-option-selected-focus-background: var(--p-listbox-option-selected-background);
  --p-text-muted-color: hsl(333 40% 90%);
}
</style>

<style scoped>
.player-bar {
  --p-button-text-secondary-color: hsl(333 40% 100%);
  --p-button-text-secondary-hover-background: hsl(333 10% 25%);
  --p-button-text-secondary-active-background: hsl(333 10% 20%);
}
.player-bar small {
  color: hsl(333 40% 90%);
}
.is-loading {
  color: hsl(333 100% 70%);
  opacity: 1;
}
@media (prefers-reduced-motion: no-preference) {
  .is-loading :deep(svg) {
    animation: osu-loading 0.8s linear infinite;
  }
}
@keyframes osu-loading {
  to {
    transform: rotate(360deg);
  }
}
.osu-player {
  position: fixed;
  z-index: 3;
  inset: auto 0 0;
}
.player-bar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  gap: 0.5rem clamp(0.5rem, 2vw, 1.5rem);
  align-items: center;
  min-height: 3.75rem;
  border-width: 1px 0 0;
  border-radius: 0;
  padding: 0.35rem clamp(0.5rem, 2vw, 1.25rem) max(0.35rem, env(safe-area-inset-bottom));
  box-shadow: 0 -4px 18px #29242d10;
}
.player-bar :deep(.p-toolbar-start),
.player-bar :deep(.p-toolbar-center),
.player-bar :deep(.p-toolbar-end) {
  min-width: 0;
  gap: 0.4rem;
}
.player-bar :deep(.p-toolbar-end) {
  justify-content: stretch;
}
.track {
  display: grid;
  min-width: 0;
}
.track-link {
  justify-self: start;
  max-width: 100%;
  min-width: 0;
  padding: 0;
  border-radius: var(--p-border-radius-sm);
}
.truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.position {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(2rem, 1fr) auto;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  font-variant-numeric: tabular-nums;
}
.volume-control {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 3ch;
  align-items: center;
  gap: 0.8rem;
  padding-inline: 0.25rem;
  font-variant-numeric: tabular-nums;
}
@media (max-width: 42rem) {
  .player-bar {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0;
  }
  .player-bar :deep(.p-toolbar-end) {
    grid-column: 1 / -1;
  }
}
</style>
