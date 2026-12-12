<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from "vue";
import { catalog, licenseUrl } from "./catalog";

const { articleId, usesPp } = defineProps<{ articleId: string; usesPp: boolean }>();
const endpoint = `/api/soundtrack/${articleId}`;
const chosen = ref<{ id: number; maxPp?: number }>();
const track = computed(() => catalog.find(({ id }) => id === chosen.value?.id));
const pending = ref(false);
const error = ref("");
const needsChatGpt = ref(false);
const player = useTemplateRef<HTMLAudioElement>("player");

onBeforeUnmount(() => player.value?.pause());

async function select() {
  pending.value = true;
  error.value = "";
  needsChatGpt.value = false;
  try {
    const response = await fetch(endpoint, { method: "POST" });
    if (response.status === 409) {
      needsChatGpt.value = true;
      return;
    }
    if (response.status === 404) {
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
    pending.value = false;
  }
}
</script>

<template>
  <section class="panel" aria-labelledby="soundtrack-heading">
    <h2 id="soundtrack-heading">この記事の曲</h2>
    <button v-if="!track" class="primary" type="button" :disabled="pending" @click="select">
      {{ pending ? "選曲中…" : usesPp ? "目標ppで選曲" : "ChatGPTで選曲" }}
    </button>
    <template v-else>
      <p>
        <a :href="`https://osu.ppy.sh/beatmapsets/${track.id}`">{{ track.title }}</a>
        —
        <a :href="track.source">{{ track.artist }} (incompetech.com)</a>
        · <a :href="licenseUrl">CC BY 4.0</a>
      </p>
      <p v-if="chosen?.maxPp">最大 {{ chosen.maxPp }} pp（osu!standard・MODなしの計算値）</p>
      <audio
        ref="player"
        :src="`${endpoint}/audio`"
        controls
        preload="none"
        :aria-label="`${track.title}の再生`"
        @error="error = '音源を再生できませんでした。'"
      />
    </template>
    <p v-if="needsChatGpt" role="alert">
      <RouterLink to="/">ChatGPTにログイン</RouterLink>して、プラン利用を許可してください。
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
