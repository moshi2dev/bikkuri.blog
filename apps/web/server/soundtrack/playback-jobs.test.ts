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

test("期限切れのジョブで待機する音声リクエストを解放する", async () => {
  let now = 0;
  const jobFor = createPlaybackJobs(() => now);
  const job = jobFor("article", "owner", true);
  if (!job) throw new Error();
  now = job.expiresAt;
  expect(jobFor("article", "owner", false)).toBeUndefined();
  await expect(job.selected.promise).resolves.toBeNull();
});

test("上限を超えると最も古いジョブだけを破棄する", async () => {
  const jobFor = createPlaybackJobs();
  const first = jobFor("first", "owner", true);
  if (!first) throw new Error();
  for (let index = 0; index < 256; index++) jobFor(String(index), "owner", true);
  await expect(first.selected.promise).resolves.toBeNull();
  expect(jobFor("first", "owner", false)).toBeUndefined();
  expect(jobFor("0", "owner", false)).toBeDefined();
});
