import { onScopeDispose, watch, type Ref } from "vue";
import type { Timeline } from "../../shared/soundtrack/timeline";

export function useIntro(
  player: Readonly<Ref<HTMLAudioElement | null>>,
  timeline: Ref<Timeline | undefined>,
  timelineError: Ref<string>,
  duration: Ref<number>,
  playing: Ref<boolean>,
) {
  let output: GainNode | undefined;
  let context: AudioContext | undefined;
  let phase: "idle" | "waiting" | "seeking" = "idle";

  function prepare(audio: HTMLAudioElement) {
    if (!context) {
      context = new AudioContext();
      output = context.createGain();
      context.createMediaElementSource(audio).connect(output).connect(context.destination);
    }
    output?.gain.setValueAtTime(0, context.currentTime);
    phase = "waiting";
  }

  function resume() {
    if (context?.state === "suspended") void context.resume();
  }

  function cancel() {
    phase = "idle";
    if (!context || !output) return;
    const now = context.currentTime;
    output.gain.cancelScheduledValues(now);
    output.gain.setValueAtTime(1, now);
  }

  function fadeIn() {
    if (phase !== "seeking" || !playing.value || player.value?.seeking || !context || !output)
      return;
    phase = "idle";
    const now = context.currentTime;
    output.gain.setValueAtTime(0, now);
    output.gain.linearRampToValueAtTime(1, now + 1.5);
  }

  watch([duration, timeline, timelineError], () => {
    const audio = player.value;
    if (
      phase !== "waiting" ||
      !audio ||
      !duration.value ||
      (!timeline.value && !timelineError.value)
    )
      return;
    const first = timeline.value?.kiai.find(
      ({ startMs }) => startMs >= 0 && startMs < duration.value * 1000,
    );
    phase = "seeking";
    audio.currentTime = (first?.startMs ?? 0) / 1000;
    fadeIn();
  });

  watch(playing, fadeIn);
  onScopeDispose(() => {
    void context?.close();
  });
  return { prepare, resume, cancel, fadeIn };
}
