import { isAddressEqual, parseUnits, type Address, type Hash, type TransactionReceipt } from "viem";
import { bangPrices, tipTransfers } from "./tip";

export async function waitForTipBlock(
  readHead: () => Promise<bigint>,
  target: bigint,
  signal: AbortSignal,
  onDelayed: () => void,
) {
  for (let retry = 0; ; retry++) {
    signal.throwIfAborted();
    const head = await readHead();
    signal.throwIfAborted();
    if (head >= target) return head;
    if (retry === 10) onDelayed();
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => {
          signal.removeEventListener("abort", cancel);
          resolve();
        },
        retry < 10 ? 2000 : 10000,
      );
      function cancel() {
        clearTimeout(timer);
        reject(signal.reason);
      }
      signal.addEventListener("abort", cancel, { once: true });
    });
  }
}

type RecordedBatch = {
  transactionHash: Hash;
  blockHash: Hash;
  logIndex: number;
  args: { count: bigint };
};

export async function readTipHistory(
  deployment: bigint,
  head: bigint,
  total: bigint,
  countAt: (block: bigint) => Promise<bigint>,
  getBatches: (from: bigint, to: bigint) => Promise<RecordedBatch[]>,
) {
  // tipCount には規定外の送金も含まれるため、探索範囲の絞り込みと欠落検出にだけ使う。
  const transactions = new Map<Hash, Map<number, Hash>>();

  async function readPage(from: bigint, to: bigint) {
    let found = 0n;
    for (const { transactionHash, logIndex, blockHash, args } of await getBatches(from, to)) {
      const indices = transactions.get(transactionHash) ?? new Map<number, Hash>();
      if (indices.has(logIndex)) continue;
      indices.set(logIndex, blockHash);
      transactions.set(transactionHash, indices);
      found += args.count;
    }
    return found;
  }

  async function collect(
    from: bigint,
    to: bigint,
    expected: bigint,
    before: bigint,
  ): Promise<void> {
    if (expected === 0n) return;
    // Polygon の公開 RPC に合わせ、ログを一度に取得する範囲を 100 ブロックに絞る。
    if (to - from >= 100n) {
      const middle = (from + to) / 2n;
      const atMiddle = await countAt(middle).catch(() => undefined);
      if (atMiddle !== undefined) {
        const left = atMiddle - before;
        await collect(from, middle, left, before);
        await collect(middle + 1n, to, expected - left, atMiddle);
        return;
      }
    }
    // 過去の状態を保持していない RPC でも、ログは新しい順に必要な分だけ取得する。
    while (to >= from && expected > 0n) {
      const start = to - from >= 100n ? to - 99n : from;
      expected -= await readPage(start, to);
      to = start - 1n;
    }
    if (expected !== 0n) throw new Error("びっくりバンの履歴が個数と一致しません。");
  }

  if (total > 0n && head - deployment >= 100n) {
    const recent = await readPage(head - 99n, head);
    await collect(deployment, head - 100n, total - recent, 0n);
  } else {
    await collect(deployment, head, total, 0n);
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
