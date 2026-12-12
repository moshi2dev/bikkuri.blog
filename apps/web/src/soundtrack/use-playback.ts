import { computed, onBeforeUnmount, ref, type Ref } from "vue";
import { articleEndpoint } from "../../shared/soundtrack/article";

import { isTrack, type Track } from "../../shared/soundtrack/track";
import { useMediaSession } from "./media-session";
import { useTrackTimeline } from "./use-track-timeline";
import { useIntro } from "./use-intro";

export function usePlayback(player: Readonly<Ref<HTMLAudioElement | null>>) {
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

  const { timeline, timelineError, video } = useTrackTimeline(articleId, track);
  const intro = useIntro(player, timeline, timelineError, duration, playing);

  function setPlaying(value: boolean) {
    playing.value = value;
    audioLoading.value = false;
  }

  function ended() {
    setPlaying(false);
    choose(index.value + 1);
  }

  function playbackError() {
    setPlaying(false);
    if (track.value) error.value = "この曲を再生できませんでした。";
  }

  function stop() {
    intro.cancel();
    articleId.value = "";
    playlist.value = [];
    player.value?.pause();
    player.value?.removeAttribute("src");
    player.value?.load();
    setPlaying(false);
  }

  function markBuffering() {
    const audio = player.value;
    if (audio && !audio.paused && !audio.ended && audio.readyState < audio.HAVE_FUTURE_DATA) {
      audioLoading.value = true;
    }
  }

  function play(audio: HTMLAudioElement) {
    intro.resume();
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
    intro.prepare(audio);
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
    intro.cancel();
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
    if (!player.value || !duration.value || !Number.isFinite(seconds)) return;
    intro.cancel();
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

  return {
    timeline,
    timelineError,
    video,
    playlist,
    index,
    track,
    pending,
    playing,
    audioLoading,
    position,
    duration,
    error,
    prepare,
    select,
    stop,
    choose,
    seek,
    toggle,
    syncTime,
    markBuffering,
    setPlaying,
    seeked: intro.fadeIn,
    ended,
    playbackError,
  };
}
