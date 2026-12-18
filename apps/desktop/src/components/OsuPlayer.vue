<script setup lang="ts">
import { Music2, Pause, Play, SkipBack, SkipForward } from "@lucide/vue";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Popover from "primevue/popover";
import Select from "primevue/select";
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import { osu, osuProfile, type OsuPreview } from "../lib/osu";
import { session } from "../lib/session";
import ActionBar from "./ActionBar.vue";
import IconButton from "./IconButton.vue";

const audio = useTemplateRef("audio");
const popover = useTemplateRef<InstanceType<typeof Popover>>("popover");
const tracks = ref<OsuPreview[]>([]);
const selected = ref(0);
const query = ref("");
const loading = ref(false);
const playing = ref(false);
const error = ref("");
const track = computed(() => tracks.value.find(({ id }) => id === selected.value));
const enabled = computed(() => session.value.connected && !!osuProfile.value);

watch(
  () => session.value.connected,
  (connected) => {
    if (connected && osu.available) void osu.getSession().catch(() => {});
    else osuProfile.value = null;
  },
  { immediate: true },
);

watch(enabled, (allowed) => {
  if (allowed) return;
  popover.value?.hide();
  audio.value?.pause();
  tracks.value = [];
  selected.value = 0;
});

async function search() {
  if (!enabled.value || loading.value) return;
  loading.value = true;
  error.value = "";
  try {
    const results = await osu.previews(query.value.trim());
    if (!enabled.value) return;
    audio.value?.pause();
    tracks.value = results;
    selected.value = results[0]?.id ?? 0;
    if (!results.length) error.value = "試聴できる曲が見つかりませんでした。";
  } catch (cause) {
    error.value = typeof cause === "string" ? cause : "osu!の曲を取得できませんでした。";
  } finally {
    loading.value = false;
  }
}

function show(event: Event) {
  popover.value?.toggle(event);
  if (!tracks.value.length) void search();
}

async function play() {
  error.value = "";
  try {
    await audio.value?.play();
  } catch {
    error.value = "試聴音源を再生できませんでした。別の曲を選んでください。";
  }
}

function toggle() {
  if (playing.value) audio.value?.pause();
  else void play();
}

async function skip(step: number) {
  const index = tracks.value.findIndex(({ id }) => id === selected.value) + step;
  const next = tracks.value[index];
  if (!next) return;
  selected.value = next.id;
  await nextTick();
  void play();
}
</script>

<template>
  <div v-if="enabled" class="osu-player">
    <audio
      ref="audio"
      :src="track?.audioUrl"
      preload="none"
      @play="playing = true"
      @pause="playing = false"
      @ended="
        playing = false;
        skip(1);
      "
    />
    <IconButton :icon="Music2" label="osu!プレイヤー" primary @click="show" />
    <Popover ref="popover" aria-label="osu!プレイヤー" class="osu-panel">
      <form class="osu-controls" @submit.prevent="search">
        <ActionBar>
          <InputText
            v-model="query"
            aria-label="曲名・アーティスト"
            placeholder="曲名・アーティスト"
            maxlength="100"
          />
          <Button type="submit" label="検索" :loading="loading" severity="secondary" rounded />
        </ActionBar>
        <Select
          v-model="selected"
          :options="tracks"
          option-label="title"
          option-value="id"
          aria-label="試聴する曲"
          placeholder="曲を選ぶ"
          fluid
          :disabled="!tracks.length"
          @change="playing = false"
        >
          <template #option="{ option }">{{ option.title }} — {{ option.artist }}</template>
        </Select>
        <ActionBar aria-label="再生操作">
          <IconButton
            :icon="SkipBack"
            label="前の曲"
            :disabled="!track || tracks[0]?.id === selected"
            @click="skip(-1)"
          />
          <IconButton
            :icon="playing ? Pause : Play"
            :label="playing ? '一時停止' : '試聴する'"
            :disabled="!track"
            primary
            @click="toggle"
          />
          <IconButton
            :icon="SkipForward"
            label="次の曲"
            :disabled="!track || tracks.at(-1)?.id === selected"
            @click="skip(1)"
          />
        </ActionBar>
        <p v-if="error" role="alert">{{ error }}</p>
      </form>
    </Popover>
  </div>
</template>

<style scoped>
.osu-player {
  position: fixed;
  z-index: 3;
  inset-inline-start: 1rem;
  bottom: max(1rem, env(safe-area-inset-bottom));
}
.osu-panel {
  width: min(24rem, calc(100vw - 2rem));
}
.osu-controls {
  display: grid;
  gap: 0.75rem;
}
.osu-controls input {
  width: min(13rem, 50vw);
}
</style>
