<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from "vue";
import { articleEndpoint } from "./article";
import FixedPlayer from "./FixedPlayer.vue";
import { useMediaSession } from "./media-session";
import { isTimeline, type Timeline } from "./timeline";
import { isTrack, type Track } from "./track";
import TrackTimeline from "./TrackTimeline.vue";

const articleId = ref("");
const playlist = ref<Track[]>([]);
const index = ref(0);
const track = computed(() => playlist.value[index.value]);
const pending = ref(false);
const playing = ref(false);
const audioLoading = ref(false);
const position = ref(0);
const duration = ref(0);
const error = ref("");
const timelineError = ref("");
const timelines = ref<Timeline[]>([]);
const timeline = ref<Timeline>();
const player = useTemplateRef<HTMLAudioElement>("player");
const video = computed(() => {
  const asset = timeline.value?.video;
  if (!track.value || !asset || asset.asset === null) return null;
  return {
    src: `${articleEndpoint(articleId.value)}/video/${track.value.id}/${asset.asset}`,
    offsetMs: asset.startMs,
  };
});

watch([articleId, track], ([id, current], _, onCleanup) => {
  timelines.value = [];
  timeline.value = undefined;
  timelineError.value = "";
  if (!id || !current) return;
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  void (async () => {
    try {
      const response = await fetch(`${articleEndpoint(id)}/timeline/${current.id}`, {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error();
      const data: unknown = await response.json();
      if (
        typeof data !== "object" ||
        data === null ||
        !("timelines" in data) ||
        !Array.isArray(data.timelines) ||
        !data.timelines.every(isTimeline)
      )
        throw new Error();
      if (controller.signal.aborted) return;
      timelines.value = data.timelines;
      timeline.value = data.timelines[0];
    } catch {
      if (!controller.signal.aborted)
        timelineError.value = "譜面の区間情報を取得できませんでした。";
    }
  })();
});

function stop() {
  articleId.value = "";
  playlist.value = [];
  player.value?.pause();
  player.value?.removeAttribute("src");
  player.value?.load();
  playing.value = false;
  audioLoading.value = false;
}

function markBuffering() {
  const audio = player.value;
  if (audio && !audio.paused && !audio.ended && audio.readyState < audio.HAVE_FUTURE_DATA) {
    audioLoading.value = true;
  }
}

function play(audio: HTMLAudioElement) {
  const source = audio.src;
  audioLoading.value = audio.readyState < audio.HAVE_FUTURE_DATA;
  void audio.play().catch((cause: unknown) => {
    if (!articleId.value || source !== audio.src) return;
    if (cause instanceof DOMException && cause.name === "AbortError") return;
    audioLoading.value = false;
    if (cause instanceof DOMException && cause.name === "NotAllowedError") {
      error.value = "ブラウザーが自動再生を止めました。「再生」を押してください。";
    } else {
      error.value = "この曲を再生できませんでした。";
    }
  });
}

function prepare(id: string) {
  stop();
  articleId.value = id;
  index.value = 0;
  position.value = 0;
  duration.value = 0;
  error.value = "";
  const audio = player.value;
  if (!audio) return;
  audio.src = `${articleEndpoint(id)}/audio`;
  play(audio);
}

async function select(signal: AbortSignal) {
  pending.value = true;
  try {
    const response = await fetch(`${articleEndpoint(articleId.value)}/select`, {
      method: "POST",
      signal,
    });
    if (response.status === 401) {
      error.value = "ChatGPTとosu!のログインを確認してください。";
      return;
    }
    if (response.status === 422) {
      error.value = "この記事に関連する譜面を複数選べませんでした。";
      return;
    }
    if (!response.ok) throw new Error();
    const data: unknown = await response.json();
    if (
      typeof data !== "object" ||
      data === null ||
      !("tracks" in data) ||
      !Array.isArray(data.tracks) ||
      data.tracks.length < 2 ||
      !data.tracks.every(isTrack)
    ) {
      throw new Error();
    }
    if (!signal.aborted) playlist.value = data.tracks;
  } catch {
    if (!signal.aborted) error.value = "選曲できませんでした。";
  } finally {
    if (!playlist.value.length) stop();
    pending.value = false;
  }
}

function toggle() {
  const audio = player.value;
  if (!audio || !track.value) return;
  error.value = "";
  if (audio.paused) play(audio);
  else audio.pause();
}

function choose(next: number) {
  const nextTrack = playlist.value[next];
  const audio = player.value;
  if (!nextTrack || !audio) return;
  if (next === index.value) return toggle();
  index.value = next;
  position.value = 0;
  duration.value = 0;
  playing.value = false;
  error.value = "";
  audio.src = `${articleEndpoint(articleId.value)}/audio/${nextTrack.id}`;
  play(audio);
}

function syncTime() {
  const audio = player.value;
  if (!audio) return;
  position.value = audio.currentTime;
  duration.value = Number.isFinite(audio.duration) ? audio.duration : 0;
}

function seek(seconds: number) {
  if (player.value && duration.value)
    player.value.currentTime = Math.max(0, Math.min(seconds, duration.value));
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
  play: () => {
    const audio = player.value;
    if (!audio || !track.value) return;
    error.value = "";
    play(audio);
  },
  pause: () => player.value?.pause(),
});

onBeforeUnmount(stop);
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
      @playing="
        playing = true;
        audioLoading = false;
      "
      @pause="
        playing = false;
        audioLoading = false;
      "
      @timeupdate="syncTime"
      @loadedmetadata="syncTime"
      @ended="
        playing = false;
        audioLoading = false;
        choose(index + 1);
      "
      @error="
        audioLoading = false;
        track && (error = 'この曲を再生できませんでした。');
      "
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
