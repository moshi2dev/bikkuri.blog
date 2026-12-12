import { unzipSync } from "fflate";

const maxArchiveBytes = 64 * 1024 * 1024;
const maxAudioBytes = 32 * 1024 * 1024;

function audioFilename(map: string) {
  let general = false;
  for (const raw of map.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("[") && line.endsWith("]")) general = line === "[General]";
    if (!general || !line.startsWith("AudioFilename:")) continue;
    const name = line.slice("AudioFilename:".length).trim().replaceAll("\\", "/");
    if (name && name.split("/").every((part) => part && part !== "." && part !== "..")) {
      return name;
    }
  }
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

export function extractAudio(archive: Uint8Array) {
  const audioPaths = new Set<string>();
  let mapBytes = 0;
  const maps = unzipSync(archive, {
    filter: ({ name, size, originalSize }) => {
      const bytes = Math.max(size, originalSize);
      if (audioType(name) && bytes > 0 && bytes <= maxAudioBytes) audioPaths.add(name);
      if (!name.toLowerCase().endsWith(".osu")) return false;
      mapBytes += bytes;
      if (mapBytes > 8 * 1024 * 1024) throw new Error("Too much beatmap data");
      return true;
    },
  });

  const referenced = new Set<string>();
  for (const [name, map] of Object.entries(maps)) {
    const audio = audioFilename(new TextDecoder().decode(map));
    if (!audio) throw new Error("No AudioFilename in beatmap");
    referenced.add(name.slice(0, name.lastIndexOf("/") + 1) + audio);
  }
  if (referenced.size !== 1) throw new Error("Beatmapset does not identify a single audio file");
  const [path] = referenced;
  const contentType = audioType(path);
  if (!contentType || !audioPaths.has(path)) throw new Error("Unsupported beatmap audio file");
  const bytes = unzipSync(archive, {
    filter: (entry) =>
      entry.name === path && Math.max(entry.size, entry.originalSize) <= maxAudioBytes,
  })[path];
  if (!bytes.length) throw new Error("Beatmap audio is empty");
  return { bytes, contentType };
}

export async function downloadAudio(id: number) {
  const response = await fetch(`https://osu.direct/api/d/${id}`, {
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok || !response.body) throw new Error("Beatmap download failed");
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
