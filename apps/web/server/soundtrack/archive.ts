import { unzipSync } from "fflate";
import { parseBeatmap } from "./beatmap";

const maxArchiveBytes = 64 * 1024 * 1024;
const maxAudioBytes = 32 * 1024 * 1024;
const maxVideoBytes = 32 * 1024 * 1024;

export interface MediaAsset {
  bytes: Uint8Array;
  contentType: string;
}

function audioType(path: string) {
  switch (path.split(".").at(-1)?.toLowerCase()) {
    case "mp3":
      return "audio/mpeg";
    case "ogg":
      return "audio/ogg";
    case "wav":
      return "audio/wav";
  }
}

function videoType(path: string) {
  switch (path.split(".").at(-1)?.toLowerCase()) {
    case "mp4":
      return "video/mp4";
    case "webm":
      return "video/webm";
    case "ogv":
      return "video/ogg";
  }
}

export function extractAudio(archive: Uint8Array) {
  if (archive.length > maxArchiveBytes) throw new Error("Beatmap archive exceeds size limit");
  const assets = new Map<string, number>();
  let mapBytes = 0;
  const maps = unzipSync(archive, {
    filter: ({ name, size, originalSize }) => {
      const bytes = Math.max(size, originalSize);
      if (bytes > 0 && (audioType(name) || videoType(name))) assets.set(name, bytes);
      if (!name.toLowerCase().endsWith(".osu")) return false;
      mapBytes += bytes;
      if (mapBytes > 8 * 1024 * 1024) throw new Error("Too much beatmap data");
      return true;
    },
  });

  const difficulties = Object.entries(maps).map(([name, data]) =>
    parseBeatmap(name, new TextDecoder().decode(data)),
  );
  const referenced = new Set(difficulties.map(({ audio }) => audio));
  if (referenced.size !== 1) throw new Error("Beatmapset does not identify a single audio file");
  const [path] = referenced;
  const contentType = audioType(path);
  const audioSize = assets.get(path);
  if (!contentType || !audioSize || audioSize > maxAudioBytes)
    throw new Error("Unsupported beatmap audio file");

  const videos: MediaAsset[] = [];
  const videoIds = new Map<string, number>();
  let videoBytes = 0;
  const timelines = difficulties.map(({ timeline }) => {
    const video = timeline.video;
    if (!video) return timeline;
    const existing = videoIds.get(video.filename);
    if (existing !== undefined) {
      video.asset = existing;
      return timeline;
    }
    const type = videoType(video.filename);
    const size = assets.get(video.filename);
    if (!type || !size || videoBytes + size > maxVideoBytes) return timeline;
    const content = unzipSync(archive, {
      filter: (entry) =>
        entry.name === video.filename && Math.max(entry.size, entry.originalSize) === size,
    })[video.filename];
    if (!content.length) return timeline;
    video.asset = videos.length;
    videoIds.set(video.filename, video.asset);
    videos.push({ bytes: content, contentType: type });
    videoBytes += size;
    return timeline;
  });

  const bytes = unzipSync(archive, {
    filter: (entry) =>
      entry.name === path && Math.max(entry.size, entry.originalSize) === audioSize,
  })[path];
  if (!bytes.length) throw new Error("Beatmap audio is empty");
  return { bytes, contentType, timelines, videos };
}

export async function downloadAudio(id: number) {
  const response = await fetch(`https://osu.direct/api/d/${id}`, {
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok || !response.body) throw new Error("Beatmap download failed");
  if (Number(response.headers.get("content-length")) > maxArchiveBytes) {
    await response.body.cancel();
    throw new Error("Beatmap archive exceeds size limit");
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxArchiveBytes) throw new Error("Beatmap archive exceeds size limit");
    chunks.push(chunk);
  }
  const archive = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    archive.set(chunk, offset);
    offset += chunk.length;
  }
  return extractAudio(archive);
}
