import { expect, test } from "vite-plus/test";
import { createPlaybackJobs, waitForSelection } from "./playback-jobs";

test("holds the audio request for the same owner until the LLM returns a selection", async () => {
  const jobFor = createPlaybackJobs();
  const job = jobFor("demo", "owner", true);
  if (!job) throw new Error("Missing playback job");
  const waiting = waitForSelection(job.selected.promise, new AbortController().signal);
  expect(jobFor("demo", "other owner", true)).toBeUndefined();
  expect(jobFor("demo", "owner", true)).toBe(job);
  job.selected.resolve({ id: 6848, maxPp: 133.03 });
  await expect(waiting).resolves.toEqual({ id: 6848, maxPp: 133.03 });
});

test("does not substitute audio after an aborted request", async () => {
  const selection = Promise.withResolvers<{ id: number; maxPp: number | null }>();
  const controller = new AbortController();
  const waiting = waitForSelection(selection.promise, controller.signal);
  controller.abort();
  selection.resolve({ id: 6848, maxPp: 133.03 });
  await expect(waiting).resolves.toBeNull();
});
