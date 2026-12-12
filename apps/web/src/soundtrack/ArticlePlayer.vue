<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from "vue";
import { articleEndpoint } from "./article";
import { catalog, licenseUrl } from "./catalog";

const articleId = ref("");
const chosen = ref<{ id: number; maxPp?: number }>();
const track = computed(() => catalog.find(({ id }) => id === chosen.value?.id));
const pending = ref(false);
const error = ref("");
const needsSignIn = ref(false);
const player = useTemplateRef<HTMLAudioElement>("player");
const autoplayBlocked = ref(false);
const audioFailed = ref(false);

function stop() {
  articleId.value = "";
  player.value?.pause();
  player.value?.removeAttribute("src");
  player.value?.load();
}

function prepare(id: string) {
  stop();
  articleId.value = id;
  chosen.value = undefined;
  error.value = "";
  needsSignIn.value = false;
  autoplayBlocked.value = false;
  audioFailed.value = false;
  const audio = player.value;
  if (!audio) return;
  audio.src = `${articleEndpoint(id)}/audio`;
  void audio.play().catch((cause: unknown) => {
    if (
      id === articleId.value &&
      cause instanceof DOMException &&
      cause.name === "NotAllowedError"
    ) {
      autoplayBlocked.value = true;
    }
  });
}

onBeforeUnmount(stop);

async function select() {
  pending.value = true;
  error.value = "";
  needsSignIn.value = false;
  try {
    const response = await fetch(`${articleEndpoint(articleId.value)}/select`, {
      method: "POST",
    });
    if (response.status === 401) {
      needsSignIn.value = true;
      return;
    }
    if (response.status === 422) {
      error.value = "目標ppに届く譜面が候補にありません。";
      return;
    }
    if (!response.ok) throw new Error();
    const data: unknown = await response.json();
    if (
      typeof data !== "object" ||
      data === null ||
      !("id" in data) ||
      typeof data.id !== "number" ||
      !catalog.some(({ id }) => id === data.id)
    )
      throw new Error();
    chosen.value = {
      id: data.id,
      maxPp: "maxPp" in data && typeof data.maxPp === "number" ? data.maxPp : undefined,
    };
  } catch {
    error.value = "選曲できませんでした。";
  } finally {
    if (!chosen.value) stop();
    pending.value = false;
  }
}

defineExpose({ prepare, select, stop });
</script>

<template>
  <section class="panel" aria-labelledby="soundtrack-heading">
    <h2 id="soundtrack-heading">この記事の曲</h2>
    <p v-if="pending" role="status">ChatGPTで選曲中…</p>
    <template v-if="track">
      <p>
        <a :href="`https://osu.ppy.sh/beatmapsets/${track.id}`">{{ track.title }}</a>
        —
        <a :href="track.source">{{ track.artist }} (incompetech.com)</a>
        · <a :href="licenseUrl">CC BY 4.0</a>
      </p>
      <p v-if="chosen?.maxPp">最大 {{ chosen.maxPp }} pp（osu!standard・MODなしの計算値）</p>
    </template>
    <audio
      v-show="track"
      ref="player"
      controls
      preload="none"
      :aria-label="track ? `${track.title}の再生` : 'この記事の曲'"
      @error="Boolean(articleId) && (audioFailed = true)"
    />
    <p v-if="track && audioFailed" role="alert">音源を再生できませんでした。</p>
    <p v-if="track && autoplayBlocked" role="status">
      ブラウザーが自動再生を止めました。再生ボタンを押してください。
    </p>
    <p v-if="needsSignIn" role="alert">
      <RouterLink to="/">ChatGPTとosu!にログイン</RouterLink>
    </p>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
audio {
  display: block;
  width: min(100%, 32rem);
}
</style>
