import { watch, type Ref } from "vue";

type Section = { startMs: number; endMs: number | null };
type Timeline = { kiai: Section[] };

export function useIntro(
  player: Readonly<Ref<HTMLAudioElement | null>>,
  timeline: Readonly<Ref<Timeline | undefined>>,
  duration: Readonly<Ref<number>>,
  playing: Readonly<Ref<boolean>>,
) {
  let context: AudioContext | undefined;
  let gain: GainNode | undefined;
  let phase: "idle" | "waiting" | "seeking" = "idle";
  function prepare() {
    const audio = player.value;
    if (!audio) return;
    if (!context) {
      context = new AudioContext();
      gain = context.createGain();
      context.createMediaElementSource(audio).connect(gain).connect(context.destination);
    }
    gain?.gain.setValueAtTime(0, context.currentTime);
    phase = "waiting";
  }
  function resume() {
    if (context?.state === "suspended") void context.resume();
  }
  function cancel() {
    phase = "idle";
    if (!context || !gain) return;
    gain.gain.cancelScheduledValues(context.currentTime);
    gain.gain.setValueAtTime(1, context.currentTime);
  }
  function fadeIn() {
    const audio = player.value;
    if (phase !== "seeking" || !playing.value || audio?.seeking || !context || !gain) return;
    phase = "idle";
    gain.gain.setValueAtTime(0, context.currentTime);
    gain.gain.linearRampToValueAtTime(1, context.currentTime + 1.5);
  }
  watch([duration, timeline], () => {
    const audio = player.value;
    if (phase !== "waiting" || !audio || !duration.value || !timeline.value) return;
    const first = timeline.value.kiai.find(
      ({ startMs }) => startMs >= 0 && startMs < duration.value * 1000,
    );
    phase = "seeking";
    audio.currentTime = (first?.startMs ?? 0) / 1000;
    fadeIn();
  });
  watch(playing, fadeIn);
  return { prepare, resume, cancel, fadeIn };
}
