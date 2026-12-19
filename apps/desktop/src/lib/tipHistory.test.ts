import { expect, test, vi } from "vite-plus/test";
import { toHex } from "viem";
import { readTipHistory, waitForTipBlock } from "./tipHistory";

test("100 ブロックずつ履歴を取得し、取引ハッシュとログ番号で重複を除く", async () => {
  const events = [11n, 41_000n, 90_000n, 90_020n].map((block, i) => ({
    block,
    blockHash: toHex(block),
    transactionHash: toHex(i),
    logIndex: 2,
    args: { count: BigInt(i + 1) },
  }));
  const countAt = async (block: bigint) =>
    events
      .filter((event) => event.block <= block)
      .reduce((sum, event) => sum + event.args.count, 0n);
  const getBatches = vi.fn(async (from: bigint, to: bigint) => {
    expect(to - from).toBeLessThan(100n);
    return events
      .filter((event) => from <= event.block && event.block <= to)
      .flatMap((event) => [event, event]);
  });
  const transactions = await readTipHistory(11n, 90_020n, 10n, countAt, getBatches);
  expect(getBatches).toHaveBeenCalledTimes(3);
  expect(transactions.size).toBe(4);
});

test("ログが欠けている場合は色別の内訳を信頼しない", async () => {
  await expect(
    readTipHistory(
      1n,
      10n,
      1n,
      async () => 0n,
      async () => [],
    ),
  ).rejects.toThrow("履歴が個数と一致しません");
});

test("デプロイ前の状態を照会せず、過去の状態を取得できなければログを遡る", async () => {
  const deployment = 55_776_848n;
  const countAt = vi.fn(async (block: bigint) => {
    if (block < deployment) throw new Error("デプロイ前");
    throw new Error("Unknown state");
  });
  const getBatches = vi.fn(async (from: bigint, to: bigint) => {
    expect(from).toBeGreaterThanOrEqual(deployment);
    expect(to - from).toBeLessThan(100n);
    const block = deployment + 350n;
    return from <= block && block <= to
      ? [{ transactionHash: toHex(1), blockHash: toHex(block), logIndex: 2, args: { count: 1n } }]
      : [];
  });
  const history = await readTipHistory(deployment, deployment + 500n, 1n, countAt, getBatches);
  expect(countAt.mock.calls).toEqual([[deployment + 200n]]);
  expect(getBatches).toHaveBeenCalledTimes(2);
  expect(history.size).toBe(1);
});

test("デプロイから 100 ブロック以内はデプロイブロックの分も 1 回で取得する", async () => {
  const countAt = vi.fn();
  const getBatches = vi.fn(async () => [
    { transactionHash: toHex(1), blockHash: toHex(10), logIndex: 0, args: { count: 1n } },
  ]);
  await readTipHistory(10n, 109n, 1n, countAt, getBatches);
  expect(getBatches).toHaveBeenCalledWith(10n, 109n);
  expect(countAt).not.toHaveBeenCalled();
});

test("10 回待っても未確定なら反映待ちを通知し、11 回目の再照会で確定したブロックを返す", async () => {
  vi.useFakeTimers();
  try {
    const readHead = vi.fn(async () => 99n);
    const delayed = vi.fn();
    const result = waitForTipBlock(readHead, 100n, new AbortController().signal, delayed);
    await vi.advanceTimersByTimeAsync(19999);
    expect(delayed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(delayed).toHaveBeenCalledTimes(1);
    expect(readHead).toHaveBeenCalledTimes(11);
    readHead.mockResolvedValue(101n);
    await vi.advanceTimersByTimeAsync(9999);
    expect(readHead).toHaveBeenCalledTimes(11);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toBe(101n);
    expect(readHead).toHaveBeenCalledTimes(12);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

test("パネルを閉じたら未確定の送金の再照会を止める", async () => {
  vi.useFakeTimers();
  try {
    const controller = new AbortController();
    const readHead = vi.fn(async () => 99n);
    const result = waitForTipBlock(readHead, 100n, controller.signal, vi.fn());
    await vi.advanceTimersByTimeAsync(20000);
    controller.abort();
    await expect(result).rejects.toMatchObject({ name: "AbortError" });
    expect(vi.getTimerCount()).toBe(0);
    expect(readHead).toHaveBeenCalledTimes(11);
  } finally {
    vi.useRealTimers();
  }
});
