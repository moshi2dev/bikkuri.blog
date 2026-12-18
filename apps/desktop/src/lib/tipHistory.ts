import { isAddressEqual, parseUnits, type Address, type Hash, type TransactionReceipt } from "viem";
import { bangPrices, tipTransfers } from "./tip";

type RecordedBatch = {
  transactionHash: Hash;
  blockHash: Hash;
  logIndex: number;
  args: { count: bigint };
};

export async function readTipHistory(
  head: bigint,
  total: bigint,
  countAt: (block: bigint) => Promise<bigint>,
  getBatches: (from: bigint, to: bigint) => Promise<RecordedBatch[]>,
) {
  // tipCount には規定外の送金も含まれるため、探索範囲の絞り込みと欠落検出にだけ使う。
  const transactions = new Map<Hash, Map<number, Hash>>();

  async function collect(from: bigint, to: bigint, before: bigint, after: bigint) {
    if (before === after) return;
    // Polygon の公開 RPC は一度に 100 ブロックまでログを返す。
    if (to - from >= 100n) {
      const middle = (from + to) / 2n;
      const atMiddle = await countAt(middle);
      await collect(from, middle, before, atMiddle);
      await collect(middle + 1n, to, atMiddle, after);
      return;
    }
    let found = 0n;
    for (const { transactionHash, logIndex, blockHash, args } of await getBatches(from, to)) {
      const indices = transactions.get(transactionHash) ?? new Map<number, Hash>();
      if (indices.has(logIndex)) continue;
      indices.set(logIndex, blockHash);
      transactions.set(transactionHash, indices);
      found += args.count;
    }
    if (found !== after - before) throw new Error("びっくりバンの履歴が個数と一致しません。");
  }

  if (total > 0n && head >= 100n) {
    const earlier = await countAt(head - 100n);
    await collect(0n, head - 100n, 0n, earlier);
    await collect(head - 99n, head, earlier, total);
  } else {
    await collect(0n, head, 0n, total);
  }
  return transactions;
}

export async function tipBreakdown(
  transactions: Awaited<ReturnType<typeof readTipHistory>>,
  getReceipt: (hash: Hash) => Promise<TransactionReceipt>,
  target: { token: Address; bang: Address; recipient: Address; articleKey: Hash; decimals: number },
) {
  const { token, bang, recipient, articleKey, decimals } = target;
  const counts = new Map<bigint, bigint>();
  let total = 0n;
  for (const [hash, indices] of transactions) {
    const receipt = await getReceipt(hash);
    if (receipt.transactionHash !== hash) continue;
    const remaining = new Map(indices);
    for (const tip of tipTransfers(receipt, token, bang)) {
      if (
        remaining.get(tip.logIndex) !== receipt.blockHash ||
        tip.articleEventId !== articleKey ||
        !isAddressEqual(tip.recipient, recipient)
      )
        continue;
      remaining.delete(tip.logIndex);
      counts.set(tip.unitAmount, (counts.get(tip.unitAmount) ?? 0n) + tip.count);
    }
  }
  const colors = bangPrices.flatMap((price) => {
    const count = counts.get(parseUnits(price.amount, decimals)) ?? 0n;
    total += count;
    return count > 0n ? [{ ...price, count }] : [];
  });
  return { colors, total };
}
