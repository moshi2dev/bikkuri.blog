import { downloadAudio } from "./archive";

export function createMediaCache(download = downloadAudio) {
  const audio = new Map<number, ReturnType<typeof downloadAudio>>();

  return function load(id: number) {
    const pending =
      audio.get(id) ??
      download(id).catch((error: unknown) => {
        if (audio.get(id) === pending) audio.delete(id);
        throw error;
      });
    audio.set(id, pending);
    if (audio.size > 4) {
      const oldest = audio.keys().next();
      if (!oldest.done) audio.delete(oldest.value);
    }
    return pending;
  };
}
