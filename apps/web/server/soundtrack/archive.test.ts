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

  expect(extractAudio(archive)).toEqual({ bytes: track, contentType: "audio/ogg" });
});

test("does not return unrelated sounds if the beatmap audio is absent", () => {
  const archive = zipSync({
    "map.osu": strToU8("[General]\nAudioFilename: missing.mp3"),
    "hitsound.mp3": new Uint8Array([0]),
  });
  expect(() => extractAudio(archive)).toThrow();
});
