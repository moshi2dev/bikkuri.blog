import type { Section, Timeline } from "../../shared/soundtrack/timeline";

export function relativePath(filename: string, member: string) {
  const path = member.trim().replaceAll("\\", "/");
  if (!path || !path.split("/").every((part) => part && part !== "." && part !== "..")) {
    throw new Error("Invalid beatmap asset path");
  }
  return filename.slice(0, filename.lastIndexOf("/") + 1) + path;
}

function number(value: string | undefined) {
  if (!value?.trim()) return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

export function parseBeatmap(filename: string, text: string) {
  const timeline: Timeline = {
    filename,
    difficulty: null,
    previewMs: null,
    bookmarksMs: [],
    kiai: [],
    breaks: [],
    video: null,
  };
  const effects = new Map<number, boolean>();
  let section = "";
  let audio: string | undefined;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("//")) continue;
    if (line.startsWith("[") && line.endsWith("]")) {
      section = line;
      continue;
    }
    const colon = line.indexOf(":");
    const key = colon < 0 ? "" : line.slice(0, colon).trim();
    const value = colon < 0 ? "" : line.slice(colon + 1).trim();
    if (section === "[General]" && key === "AudioFilename") audio = relativePath(filename, value);
    if (section === "[General]" && key === "PreviewTime") {
      const time = number(value);
      if (time !== null && time >= 0) timeline.previewMs = time;
    }
    if (section === "[Metadata]" && key === "Version" && value) timeline.difficulty = value;
    if (section === "[Editor]" && key === "Bookmarks") {
      timeline.bookmarksMs = value.split(",").flatMap((item) => {
        const time = number(item);
        return time === null ? [] : [time];
      });
    }
    if (section === "[TimingPoints]") {
      const fields = line.split(",");
      const time = number(fields[0]);
      const flag = number(fields[7]);
      if (time !== null && flag !== null && Number.isInteger(flag)) {
        effects.set(time, (flag & 1) !== 0);
      }
    }
    if (section === "[Events]") {
      const [, start, end] = /^(?:2|Break),(-?\d+),(-?\d+)(?:,.*)?$/.exec(line) ?? [];
      if (start !== undefined && end !== undefined && Number(end) > Number(start)) {
        timeline.breaks.push({ startMs: Number(start), endMs: Number(end) });
      }
      const video = /^(?:1|Video),(-?\d+),(?:"([^"]+)"|([^,]+))(?:,.*)?$/.exec(line);
      if (video && !timeline.video) {
        timeline.video = {
          filename: relativePath(filename, video[2] ?? video[3]),
          startMs: Number(video[1]),
          asset: null,
        };
      }
    }
  }
  let kiai: Section | undefined;
  for (const [time, enabled] of [...effects].sort(([a], [b]) => a - b)) {
    if (enabled && !kiai) {
      kiai = { startMs: time, endMs: null };
      timeline.kiai.push(kiai);
    } else if (!enabled && kiai) {
      kiai.endMs = time;
      kiai = undefined;
    }
  }
  if (!audio) throw new Error("No AudioFilename in beatmap");
  return { audio, timeline };
}
