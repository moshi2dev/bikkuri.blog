import { computed, ref, watch, type Ref } from "vue";
import { articleEndpoint } from "../../shared/soundtrack/article";
import { isTimeline, type Timeline } from "../../shared/soundtrack/timeline";
import type { Track } from "../../shared/soundtrack/track";

export function useTrackTimeline(
  articleId: Readonly<Ref<string>>,
  track: Readonly<Ref<Track | undefined>>,
) {
  const timelineError = ref("");
  const timeline = ref<Timeline>();
  const video = computed(() => {
    const offsetMs = timeline.value?.videoStartMs;
    if (!track.value || offsetMs == null) return null;
    return {
      src: `${articleEndpoint(articleId.value)}/video/${track.value.id}`,
      offsetMs,
    };
  });

  watch([articleId, track], async ([id, current], _, onCleanup) => {
    timeline.value = undefined;
    timelineError.value = "";
    if (!id || !current) return;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    try {
      const response = await fetch(`${articleEndpoint(id)}/timeline/${current.id}`, {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error();
      const data: unknown = await response.json();
      if (!isTimeline(data)) throw new Error();
      if (!controller.signal.aborted) timeline.value = data;
    } catch {
      if (!controller.signal.aborted)
        timelineError.value = "譜面の区間情報を取得できませんでした。";
    }
  });

  return { timelineError, timeline, video };
}
