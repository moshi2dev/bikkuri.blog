<script setup lang="ts">
import { ref, useTemplateRef, watch } from "vue";

const props = defineProps<{ src: string; offsetMs: number; position: number; playing: boolean }>();
const video = useTemplateRef<HTMLVideoElement>("video");
const failed = ref(false);

function sync() {
  const media = video.value;
  if (failed.value || !media || !media.readyState) return;
  const time = props.position - props.offsetMs / 1000;
  if (time < 0 || time >= media.duration) {
    media.pause();
    return;
  }
  if (Math.abs(media.currentTime - time) > 0.35) media.currentTime = time;
  if (props.playing && media.paused) {
    void media.play().catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === "AbortError")) failed.value = true;
    });
  } else if (!props.playing && !media.paused) media.pause();
}

watch(
  () => props.src,
  () => {
    failed.value = false;
  },
);
watch(() => [props.position, props.playing, props.offsetMs], sync);
</script>

<template>
  <video
    v-show="!failed && position * 1000 >= offsetMs"
    ref="video"
    :src="src"
    muted
    playsinline
    preload="metadata"
    aria-label="譜面の背景動画"
    @loadedmetadata="sync"
    @error="failed = true"
  />
  <span v-if="failed" role="status">動画を再生できませんでした。</span>
</template>

<style scoped>
video {
  width: clamp(5.5rem, 20vw, 11rem);
  aspect-ratio: 16 / 9;
  border-radius: 0.55rem;
  object-fit: contain;
  background: #121014;
}
</style>
