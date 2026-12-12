export interface Track {
  id: number;
  title: string;
  artist: string;
  cover: string | null;
  maxPp: number | null;
}

export function isCover(value: unknown): value is string {
  return typeof value === "string" && value.startsWith("https://assets.ppy.sh/beatmaps/");
}

export function isTrack(value: unknown): value is Track {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "number" &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    "title" in value &&
    typeof value.title === "string" &&
    "artist" in value &&
    typeof value.artist === "string" &&
    "cover" in value &&
    (value.cover === null || isCover(value.cover)) &&
    "maxPp" in value &&
    (value.maxPp === null || (typeof value.maxPp === "number" && Number.isFinite(value.maxPp)))
  );
}
