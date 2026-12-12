import { unzipSync } from "fflate";
import type { Section, Timeline } from "../../shared/soundtrack/timeline";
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

function collectSections(sections: Section[]) {
  const byStart = new Map<number, Section>();
  for (const section of sections) {
    const previous = byStart.get(section.startMs);
    if (!previous || (section.endMs ?? Infinity) > (previous.endMs ?? Infinity))
      byStart.set(section.startMs, section);
  }
  return [...byStart.values()].sort((left, right) => left.startMs - right.startMs);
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

  const beatmaps = Object.entries(maps).map(([name, data]) =>
    parseBeatmap(name, new TextDecoder().decode(data)),
  );
  const referenced = new Set(beatmaps.map(({ audio }) => audio));
  if (referenced.size !== 1) throw new Error("Beatmapset does not identify a single audio file");
  const [path] = referenced;
  const contentType = audioType(path);
  const audioSize = assets.get(path);
  if (!contentType || !audioSize || audioSize > maxAudioBytes)
    throw new Error("Unsupported beatmap audio file");

  const timelines = beatmaps.map(({ timeline }) => timeline);
  const timeline: Timeline = {
    previewMs: timelines.find(({ previewMs }) => previewMs !== null)?.previewMs ?? null,
    bookmarksMs: [...new Set(timelines.flatMap(({ bookmarksMs }) => bookmarksMs))].sort(
      (left, right) => left - right,
    ),
    kiai: collectSections(timelines.flatMap(({ kiai }) => kiai)),
    breaks: collectSections(timelines.flatMap(({ breaks }) => breaks)),
    videoStartMs: null,
  };
  let video: MediaAsset | undefined;
  for (const map of beatmaps) {
    const name = map.video;
    if (!name) continue;
    const type = videoType(name);
    const size = assets.get(name);
    if (!type || !size || size > maxVideoBytes) continue;
    const content = unzipSync(archive, {
      filter: (entry) => entry.name === name && Math.max(entry.size, entry.originalSize) === size,
    })[name];
    if (!content.length) continue;
    timeline.videoStartMs = map.timeline.videoStartMs;
    video = { bytes: content, contentType: type };
    break;
  }

  const bytes = unzipSync(archive, {
    filter: (entry) =>
      entry.name === path && Math.max(entry.size, entry.originalSize) === audioSize,
  })[path];
  if (!bytes.length) throw new Error("Beatmap audio is empty");
  return { bytes, contentType, timeline, video };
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
