import { expect, test, vi } from "vite-plus/test";
import { toHex } from "viem";
import { readTipHistory } from "./tipHistory";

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
  const transactions = await readTipHistory(90_020n, 10n, countAt, getBatches);
  expect(getBatches).toHaveBeenCalledTimes(3);
  expect(transactions.size).toBe(4);
});

test("ログが欠けている場合は色別の内訳を信頼しない", async () => {
  await expect(
    readTipHistory(
      10n,
      1n,
      async () => 0n,
      async () => [],
    ),
  ).rejects.toThrow("履歴が個数と一致しません");
});
