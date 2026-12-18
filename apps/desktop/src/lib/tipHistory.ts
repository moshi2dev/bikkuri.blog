import { parseUnits } from "viem";
import { bangPrices } from "./tip";

type RecordedBatch = { unitAmount: bigint; count: bigint };

export async function readTipHistory(
  head: bigint,
  total: bigint,
  countAt: (block: bigint) => Promise<bigint>,
  getBatches: (from: bigint, to: bigint) => Promise<RecordedBatch[]>,
) {
  const counts = new Map<bigint, bigint>();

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
    for (const { unitAmount, count } of await getBatches(from, to)) {
      found += count;
      counts.set(unitAmount, (counts.get(unitAmount) ?? 0n) + count);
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
  return counts;
}

export function groupTipColors(counts: ReadonlyMap<bigint, bigint>, decimals: number) {
  let other = Array.from(counts.values()).reduce((sum, count) => sum + count, 0n);
  const colors = bangPrices.flatMap((price) => {
    const count = counts.get(parseUnits(price.amount, decimals)) ?? 0n;
    other -= count;
    return count > 0n ? [{ ...price, count }] : [];
  });
  return { colors, other };
}
