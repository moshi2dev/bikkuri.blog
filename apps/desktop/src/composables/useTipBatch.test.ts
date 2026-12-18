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

function setup(send: (amount: string, count: number) => Promise<void>) {
  return scope.run(() => useTipBatch(send))!;
}

function pendingTransfer() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("最後の操作から 1 秒後に一度だけ依頼し、次回は 1 回分から始める", async () => {
  const send = vi.fn().mockResolvedValue(undefined);
  const batch = setup(send);
  batch.add("10");
  await vi.advanceTimersByTimeAsync(900);
  batch.add("10");
  batch.add("10");
  expect(batch.count.value).toBe(3);
  await vi.advanceTimersByTimeAsync(999);
  expect(send).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(send.mock.calls).toEqual([["10", 3]]);
  batch.add("10");
  await vi.advanceTimersByTimeAsync(1000);
  expect(send.mock.calls).toEqual([
    ["10", 3],
    ["10", 1],
  ]);
});

test("先の送金が終わるまで待ち、間隔が空いても待機分をまとめて送る", async () => {
  const first = pendingTransfer();
  const send = vi.fn().mockResolvedValue(undefined).mockReturnValueOnce(first.promise);
  const batch = setup(send);
  batch.add("10");
  await vi.advanceTimersByTimeAsync(1000);
  batch.add("10");
  await vi.advanceTimersByTimeAsync(2000);
  batch.add("10");
  await vi.advanceTimersByTimeAsync(1000);
  expect(send.mock.calls).toEqual([["10", 1]]);
  first.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(send.mock.calls).toEqual([
    ["10", 1],
    ["10", 2],
  ]);
});

test("先の送金が終わっても次回分の最後の操作から 1 秒は待つ", async () => {
  const first = pendingTransfer();
  const send = vi.fn().mockResolvedValue(undefined).mockReturnValueOnce(first.promise);
  const batch = setup(send);
  batch.add("10");
  await vi.advanceTimersByTimeAsync(1000);
  batch.add("10");
  await vi.advanceTimersByTimeAsync(1800);
  batch.add("10");
  first.resolve();
  await vi.advanceTimersByTimeAsync(999);
  expect(send.mock.calls).toEqual([["10", 1]]);
  await vi.advanceTimersByTimeAsync(1);
  expect(send.mock.calls).toEqual([
    ["10", 1],
    ["10", 2],
  ]);
});

test("切断時や画面を離れたときに待機分を破棄する", async () => {
  const send = vi.fn().mockResolvedValue(undefined);
  const batch = setup(send);
  batch.add("10");
  batch.cancel();
  await vi.advanceTimersByTimeAsync(1000);
  expect(send).not.toHaveBeenCalled();
  batch.add("10");
  expect(batch.count.value).toBe(1);
  scope.stop();
  await vi.advanceTimersByTimeAsync(1000);
  expect(send).not.toHaveBeenCalled();
});

test("送金結果が不明なら待機時間が過ぎた次回分も破棄する", async () => {
  const first = pendingTransfer();
  const send = vi.fn().mockReturnValueOnce(first.promise);
  const batch = setup(send);
  batch.add("10");
  await vi.advanceTimersByTimeAsync(1000);
  expect(batch.sending.value).toBe(true);
  batch.add("10");
  await vi.advanceTimersByTimeAsync(1000);
  batch.cancel();
  first.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(batch.sending.value).toBe(false);
  expect(batch.count.value).toBe(0);
  expect(send.mock.calls).toEqual([["10", 1]]);
});

test("異なる単価を混ぜて押すと単価ごとにまとめ、先の送金の完了を待つ", async () => {
  const first = pendingTransfer();
  const send = vi.fn().mockResolvedValue(undefined).mockReturnValueOnce(first.promise);
  const batch = setup(send);
  batch.add("30");
  batch.add("10");
  batch.add("30");
  expect(batch.count.value).toBe(3);
  await vi.advanceTimersByTimeAsync(1000);
  expect(send.mock.calls).toEqual([["30", 2]]);
  expect(batch.count.value).toBe(1);
  first.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(send.mock.calls).toEqual([
    ["30", 2],
    ["10", 1],
  ]);
});
