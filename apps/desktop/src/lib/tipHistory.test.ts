import { expect, test, vi } from "vite-plus/test";
import { parseUnits } from "viem";
import { groupTipColors, readTipHistory } from "./tipHistory";

test("新旧の送金をブロックごとに取得し、最小単位から色別の個数を集計する", async () => {
  const decimals = 18;
  const blue = parseUnits("10", decimals);
  const orange = parseUnits("50", decimals);
  const legacy = parseUnits("0.5", decimals);
  const events = [
    { block: 11n, unitAmount: blue, count: 1n },
    { block: 41_000n, unitAmount: orange, count: 2n },
    { block: 90_000n, unitAmount: blue, count: 3n },
    { block: 90_020n, unitAmount: legacy, count: 4n },
  ];
  const countAt = async (block: bigint) =>
    events.filter((event) => event.block <= block).reduce((sum, event) => sum + event.count, 0n);
  const getBatches = vi.fn(async (from: bigint, to: bigint) => {
    expect(to - from).toBeLessThan(100n);
    return events.filter((event) => from <= event.block && event.block <= to);
  });
  const counts = await readTipHistory(90_020n, 10n, countAt, getBatches);
  expect(getBatches).toHaveBeenCalledTimes(3);
  const { colors, other } = groupTipColors(counts, decimals);
  expect(colors.map(({ name, count }) => [name, count])).toEqual([
    ["青", 4n],
    ["オレンジ", 2n],
  ]);
  expect(other).toBe(4n);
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
