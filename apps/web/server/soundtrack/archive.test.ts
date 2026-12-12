import { strToU8, zipSync } from "fflate";
import { expect, test } from "vite-plus/test";
import { extractAudio } from "./archive.ts";

test("extracts all bytes of the audio named in General, not the first audio entry", () => {
  const track = Uint8Array.from({ length: 65_536 }, (_, index) => index % 127);
  const archive = zipSync({
    "map/hitsound.mp3": new Uint8Array([0]),
    "map/difficulty.osu": strToU8(
      "\uFEFFosu file format v14\r\n[Metadata]\r\nAudioFilename: hitsound.mp3\r\n[General]\r\nAudioFilename: music/雨.ogg\r\nPreviewTime: 1234",
    ),
    "map/music/雨.ogg": track,
  });

  expect(extractAudio(archive)).toMatchObject({
    bytes: track,
    contentType: "audio/ogg",
    timelines: [{ filename: "map/difficulty.osu", previewMs: 1234 }],
  });
});

test("preserves per-difficulty sections and the actual declared video asset", () => {
  const base = "[General]\nAudioFilename: audio.mp3\n";
  const video = new Uint8Array([4, 2, 6]);
  const archive = zipSync({
    "normal.osu": strToU8(
      base +
        `PreviewTime: 5100
[Metadata]
Version: Normal
[Editor]
Bookmarks: 5000,8000
[Events]
Video,-250,"clip with, comma.webm"
2,7000,7800
[TimingPoints]
4000,200,4,1,0,70,1,0
5000,200,4,1,0,70,1,1
5500,-100,4,1,0,70,0,9
6000,-100,4,1,0,70,0,8
9000,200,4,1,0,70,1,1
`,
    ),
    "hard.osu": strToU8(base + "[Metadata]\nVersion: Hard"),
    "audio.mp3": new Uint8Array([3, 7, 8]),
    "clip with, comma.webm": video,
  });

  expect(extractAudio(archive)).toMatchObject({
    timelines: [
      {
        difficulty: "Normal",
        previewMs: 5100,
        bookmarksMs: [5000, 8000],
        kiai: [
          { startMs: 5000, endMs: 6000 },
          { startMs: 9000, endMs: null },
        ],
        breaks: [{ startMs: 7000, endMs: 7800 }],
        video: { filename: "clip with, comma.webm", startMs: -250, asset: 0 },
      },
      { difficulty: "Hard", previewMs: null, kiai: [], video: null },
    ],
    videos: [{ bytes: video, contentType: "video/webm" }],
  });
});

test("does not return unrelated sounds if the beatmap audio is absent", () => {
  const archive = zipSync({
    "map.osu": strToU8("[General]\nAudioFilename: missing.mp3"),
    "hitsound.mp3": new Uint8Array([0]),
  });
  expect(() => extractAudio(archive)).toThrow();
});
