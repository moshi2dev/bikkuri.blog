import { computed, ref, watch, type Ref } from "vue";
import { articleEndpoint } from "../../shared/soundtrack/article";
import { isTimeline, type Timeline } from "../../shared/soundtrack/timeline";
import type { Track } from "../../shared/soundtrack/track";

export function useTrackTimeline(
  articleId: Readonly<Ref<string>>,
  track: Readonly<Ref<Track | undefined>>,
) {
  const timelineError = ref("");
  const timelines = ref<Timeline[]>([]);
  const timeline = ref<Timeline>();
  const video = computed(() => {
    const asset = timeline.value?.video;
    if (!track.value || !asset || asset.asset === null) return null;
    return {
      src: `${articleEndpoint(articleId.value)}/video/${track.value.id}/${asset.asset}`,
      offsetMs: asset.startMs,
    };
  });

  watch([articleId, track], async ([id, current], _, onCleanup) => {
    timelines.value = [];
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
  });

  return { timelineError, timelines, timeline, video };
}
