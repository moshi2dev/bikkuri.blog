import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { effectScope } from "vue";
import { useTipBatch } from "./useTipBatch";

let scope: ReturnType<typeof effectScope>;

beforeEach(() => {
  vi.useFakeTimers();
  scope = effectScope();
});

afterEach(() => {
  scope.stop();
  vi.useRealTimers();
});

function setup(send: (count: number) => Promise<void>) {
  return scope.run(() => useTipBatch(send))!;
}

function pendingTransfer() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("最後の操作から 1.5 秒後に一度だけ依頼し、次回は 1 回分から始める", async () => {
  const send = vi.fn().mockResolvedValue(undefined);
  const batch = setup(send);
  batch.add();
  await vi.advanceTimersByTimeAsync(1400);
  batch.add();
  batch.add();
  expect(batch.count.value).toBe(3);
  await vi.advanceTimersByTimeAsync(1499);
  expect(send).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(send.mock.calls).toEqual([[3]]);
  batch.add();
  await vi.advanceTimersByTimeAsync(1500);
  expect(send.mock.calls).toEqual([[3], [1]]);
});

test("先の送金が終わるまで待ち、間隔が空いても待機分をまとめて送る", async () => {
  const first = pendingTransfer();
  const send = vi.fn().mockResolvedValue(undefined).mockReturnValueOnce(first.promise);
  const batch = setup(send);
  batch.add();
  await vi.advanceTimersByTimeAsync(1500);
  batch.add();
  await vi.advanceTimersByTimeAsync(2000);
  batch.add();
  await vi.advanceTimersByTimeAsync(1500);
  expect(send.mock.calls).toEqual([[1]]);
  first.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(send.mock.calls).toEqual([[1], [2]]);
});

test("先の送金が終わっても次回分の最後の操作から 1.5 秒は待つ", async () => {
  const first = pendingTransfer();
  const send = vi.fn().mockResolvedValue(undefined).mockReturnValueOnce(first.promise);
  const batch = setup(send);
  batch.add();
  await vi.advanceTimersByTimeAsync(1500);
  batch.add();
  await vi.advanceTimersByTimeAsync(1800);
  batch.add();
  first.resolve();
  await vi.advanceTimersByTimeAsync(1499);
  expect(send.mock.calls).toEqual([[1]]);
  await vi.advanceTimersByTimeAsync(1);
  expect(send.mock.calls).toEqual([[1], [2]]);
});

test("切断時や画面を離れたときに待機分を破棄する", async () => {
  const send = vi.fn().mockResolvedValue(undefined);
  const batch = setup(send);
  batch.add();
  batch.cancel();
  await vi.advanceTimersByTimeAsync(1500);
  expect(send).not.toHaveBeenCalled();
  batch.add();
  expect(batch.count.value).toBe(1);
  scope.stop();
  await vi.advanceTimersByTimeAsync(1500);
  expect(send).not.toHaveBeenCalled();
});

test("送金結果が不明なら待機時間が過ぎた次回分も破棄する", async () => {
  const first = pendingTransfer();
  const send = vi.fn().mockReturnValueOnce(first.promise);
  const batch = setup(send);
  batch.add();
  await vi.advanceTimersByTimeAsync(1500);
  expect(batch.sending.value).toBe(true);
  batch.add();
  await vi.advanceTimersByTimeAsync(1500);
  batch.cancel();
  first.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(batch.sending.value).toBe(false);
  expect(batch.count.value).toBe(0);
  expect(send.mock.calls).toEqual([[1]]);
});
