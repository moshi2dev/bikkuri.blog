export interface Section {
  startMs: number;
  endMs: number | null;
}

export interface Timeline {
  previewMs: number | null;
  bookmarksMs: number[];
  kiai: Section[];
  breaks: Section[];
  videoStartMs: number | null;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function section(value: unknown): value is Section {
  return record(value) && finite(value.startMs) && (value.endMs === null || finite(value.endMs));
}

export function isTimeline(value: unknown): value is Timeline {
  return (
    record(value) &&
    (value.previewMs === null || finite(value.previewMs)) &&
    Array.isArray(value.bookmarksMs) &&
    value.bookmarksMs.every(finite) &&
    Array.isArray(value.kiai) &&
    value.kiai.every(section) &&
    Array.isArray(value.breaks) &&
    value.breaks.every(section) &&
    (value.videoStartMs === null || finite(value.videoStartMs))
  );
}
