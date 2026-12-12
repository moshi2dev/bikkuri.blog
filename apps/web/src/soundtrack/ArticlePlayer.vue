<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from "vue";
import { articleEndpoint } from "./article";
import { isTrack, type Track } from "./track";

const articleId = ref("");
const playlist = ref<Track[]>([]);
const index = ref(0);
const track = computed(() => playlist.value[index.value]);
const pending = ref(false);
const playing = ref(false);
const position = ref(0);
const duration = ref(0);
const error = ref("");
const player = useTemplateRef<HTMLAudioElement>("player");

function stop() {
  articleId.value = "";
  player.value?.pause();
  player.value?.removeAttribute("src");
  player.value?.load();
  playing.value = false;
}

function play(audio: HTMLAudioElement) {
  const source = audio.src;
  void audio.play().catch((cause: unknown) => {
    if (!articleId.value || source !== audio.src) return;
    if (cause instanceof DOMException && cause.name === "NotAllowedError") {
      error.value = "ブラウザーが自動再生を止めました。「再生」を押してください。";
    } else if (!(cause instanceof DOMException && cause.name === "AbortError")) {
      error.value = "この曲を再生できませんでした。";
    }
  });
}

function prepare(id: string) {
  stop();
  articleId.value = id;
  playlist.value = [];
  index.value = 0;
  position.value = 0;
  duration.value = 0;
  error.value = "";
  const audio = player.value;
  if (!audio) return;
  audio.src = `${articleEndpoint(id)}/audio`;
  play(audio);
}

async function select() {
  pending.value = true;
  try {
    const response = await fetch(`${articleEndpoint(articleId.value)}/select`, { method: "POST" });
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
    playlist.value = data.tracks;
  } catch {
    error.value = "選曲できませんでした。";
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

function seek(event: Event) {
  if (player.value && event.target instanceof HTMLInputElement) {
    player.value.currentTime = event.target.valueAsNumber;
  }
}

function time(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

onBeforeUnmount(stop);
defineExpose({ prepare, select, stop });
</script>

<template>
  <section class="panel" aria-labelledby="soundtrack-heading">
    <h2 id="soundtrack-heading">この記事のプレイリスト</h2>
    <p v-if="pending" role="status">osu!の譜面を検索して選曲中…</p>
    <template v-if="track">
      <div class="deck">
        <div class="now">
          <img v-if="track.cover" :src="track.cover" alt="" width="72" height="48" />
          <div>
            <a :href="`https://osu.ppy.sh/beatmapsets/${track.id}`">{{ track.title }}</a>
            <span>{{ track.artist }}</span>
          </div>
        </div>
        <div class="controls transport">
          <button type="button" :disabled="index === 0" @click="choose(index - 1)">前の曲</button>
          <button type="button" @click="toggle">{{ playing ? "一時停止" : "再生" }}</button>
          <button
            type="button"
            :disabled="index + 1 === playlist.length"
            @click="choose(index + 1)"
          >
            次の曲
          </button>
          <span class="time">{{ time(position) }} / {{ time(duration) }}</span>
          <input
            type="range"
            aria-label="再生位置"
            min="0"
            :max="duration"
            step="0.1"
            :value="position"
            :disabled="!duration"
            @input="seek"
          />
        </div>
      </div>
      <ol class="tracks">
        <li v-for="(item, offset) in playlist" :key="item.id">
          <button type="button" :aria-pressed="offset === index" @click="choose(offset)">
            <img v-if="item.cover" :src="item.cover" alt="" width="54" height="36" loading="lazy" />
            <span>{{ item.title }}<small>{{ item.artist }}</small></span>
            <small v-if="item.maxPp !== null" class="pp" title="osu!standard・MODなしの最大計算値">
              {{ item.maxPp }} pp
            </small>
          </button>
        </li>
      </ol>
    </template>
    <audio
      ref="player"
      preload="none"
      @playing="playing = true"
      @pause="playing = false"
      @timeupdate="syncTime"
      @loadedmetadata="syncTime"
      @ended="
        playing = false;
        choose(index + 1);
      "
      @error="track && (error = 'この曲を再生できませんでした。')"
    />
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.deck {
  padding: 0.9rem;
  border-radius: 1rem;
  background: #211c2b;
  color: #fff;
}
.deck a {
  color: #ffd4ed;
}
.now {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}
.now span,
.tracks small {
  display: block;
}
.now img,
.tracks img {
  flex: none;
  object-fit: cover;
  border-radius: 0.4rem;
}
.transport {
  gap: 0.4rem;
}
.transport button {
  color: var(--ink);
}
.transport input {
  flex: 1 1 8rem;
  min-width: 0;
  accent-color: #ed86bc;
  padding-inline: 0;
}
.time,
.pp {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.tracks {
  display: grid;
  gap: 0.35rem;
  padding: 0;
  list-style: none;
}
.tracks button {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 0.65rem;
  border-radius: 0.65rem;
  text-align: start;
}
.tracks button[aria-pressed="true"] {
  border-color: #aa3975;
  background: #fff1f8;
}
.tracks .pp {
  margin-inline-start: auto;
}
</style>
