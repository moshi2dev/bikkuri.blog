import { expect, test } from "vite-plus/test";
import { mediaResponse } from "./media-response";

const asset = { bytes: new Uint8Array([1, 2, 3, 4]), contentType: "audio/ogg" };

test.each([
  ["bytes=1-2", [2, 3]],
  ["bytes=2-", [3, 4]],
  ["bytes=-1", [4]],
  ["bytes=1-99", [2, 3, 4]],
] as const)("再生位置を指定したリクエストに該当範囲を返す: %s", async (range, expected) => {
  const response = mediaResponse(asset, range);
  expect(response.status).toBe(206);
  expect([...new Uint8Array(await response.arrayBuffer())]).toEqual(expected);
  expect(Number(response.headers.get("content-length"))).toBe(expected.length);
});
test.each(["bytes=4-", "bytes=2-1", "bytes=-0", "bytes=-", "bytes=1-2,3-4"])(
  "無効な範囲は配信しない: %s",
  (range) => {
    const response = mediaResponse(asset, range);
    expect(response.status).toBe(416);
    expect(response.body).toBeNull();
  },
);
