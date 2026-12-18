import { onScopeDispose, watch, type Ref } from "vue";
import type { Track } from "./osuSoundtrack";

interface Playback {
  track: Readonly<Ref<Track | undefined>>;
  playlist: Readonly<Ref<Track[]>>;
  index: Readonly<Ref<number>>;
  playing: Readonly<Ref<boolean>>;
  duration: Readonly<Ref<number>>;
  position: Readonly<Ref<number>>;
  play: () => void;
  pause: () => void;
  choose: (index: number) => void;
  seek: (seconds: number) => void;
}

export function useMediaSession(playback: Playback) {
  if (!("mediaSession" in navigator) || typeof MediaMetadata !== "function") return;
  const session = navigator.mediaSession;
  const action = (name: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
    try {
      session.setActionHandler(name, handler);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "NotSupportedError")) throw error;
    }
  };

  watch(
    [playback.track, playback.index, playback.playlist],
    ([track, index, playlist], _, cleanup) => {
      if (!track) return;
      session.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        artwork: track.cover ? [{ src: track.cover }] : [],
      });
      const handlers: [MediaSessionAction, MediaSessionActionHandler | null][] = [
        ["play", playback.play],
        ["pause", playback.pause],
        ["previoustrack", index > 0 ? () => playback.choose(index - 1) : null],
        ["nexttrack", index + 1 < playlist.length ? () => playback.choose(index + 1) : null],
        [
          "seekbackward",
          ({ seekOffset }) => playback.seek(playback.position.value - (seekOffset ?? 10)),
        ],
        [
          "seekforward",
          ({ seekOffset }) => playback.seek(playback.position.value + (seekOffset ?? 10)),
        ],
        [
          "seekto",
          ({ seekTime }) => {
            if (seekTime !== undefined) playback.seek(seekTime);
          },
        ],
      ];
      for (const [name, handler] of handlers) action(name, handler);
      cleanup(() => {
        session.metadata = null;
        for (const [name] of handlers) action(name, null);
      });
    },
  );

  watch([playback.track, playback.playing], ([track, playing]) => {
    session.playbackState = !track ? "none" : playing ? "playing" : "paused";
  });
  watch([playback.track, playback.duration, playback.position], ([track, duration, position]) => {
    if (track && Number.isFinite(duration) && duration > 0 && Number.isFinite(position))
      session.setPositionState?.({ duration, position: Math.max(0, Math.min(position, duration)) });
    else session.setPositionState?.();
  });
  onScopeDispose(() => {
    session.playbackState = "none";
    session.setPositionState?.();
  });
}
