import { expect, test } from "vite-plus/test";
import { createPlaybackJobs, waitForSelection } from "./playback-jobs";

test("holds the audio request for the same owner until the LLM returns a selection", async () => {
  const jobFor = createPlaybackJobs();
  const job = jobFor("demo", "owner", true);
  if (!job) throw new Error("Missing playback job");
  const waiting = waitForSelection(job.selected.promise, new AbortController().signal);
  expect(jobFor("demo", "other owner", true)).toBeUndefined();
  expect(jobFor("demo", "owner", true)).toBe(job);
  const track = { id: 6848, title: "Rocket", artist: "Artist", cover: null, maxPp: 133.03 };
  job.selected.resolve([track]);
  await expect(waiting).resolves.toEqual([track]);
});

test("does not substitute audio after an aborted request", async () => {
  const selection = Promise.withResolvers<never[]>();
  const controller = new AbortController();
  const waiting = waitForSelection(selection.promise, controller.signal);
  controller.abort();
  selection.resolve([]);
  await expect(waiting).resolves.toBeNull();
});
