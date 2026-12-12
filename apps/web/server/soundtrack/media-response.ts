import type { MediaAsset } from "./archive";

export function mediaResponse({ bytes, contentType }: MediaAsset, rangeHeader: string | undefined) {
  const length = bytes.length;
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  if (!rangeHeader) {
    headers.set("Content-Length", String(length));
    return new Response(Uint8Array.from(bytes), { headers });
  }
  const range = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
  const [, first, last] = range ?? [];
  const start = first ? Number(first) : Math.max(0, length - Number(last));
  const end = first && last ? Math.min(length - 1, Number(last)) : length - 1;
  if (
    !range ||
    (!first && !last) ||
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start >= length ||
    end < start
  ) {
    headers.set("Content-Range", `bytes */${length}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set("Content-Range", `bytes ${start}-${end}/${length}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(Uint8Array.from(bytes.subarray(start, end + 1)), { status: 206, headers });
}
