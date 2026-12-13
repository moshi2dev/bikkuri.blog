import {
  erc20Abi,
  formatUnits,
  isAddress,
  parseEventLogs,
  parseUnits,
  zeroAddress,
  type Address,
  type TransactionReceipt,
} from "viem";
import * as v from "valibot";

const tipAddress = v.custom<Address>(
  (value) => typeof value === "string" && isAddress(value) && value !== zeroAddress,
);

const decimalAmount = v.pipe(v.string(), v.regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/));

export const tipSettings = v.object({
  recipient: tipAddress,
  token: tipAddress,
  amount: decimalAmount,
});

export const walletConnectProjectId = v.pipe(v.string(), v.minLength(1));

export function createTipBatch(send: (count: number) => void) {
  let count = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function cancel() {
    clearTimeout(timer);
    timer = undefined;
    count = 0;
  }

  function add() {
    count++;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const total = count;
      cancel();
      send(total);
    }, 1500);
    return count;
  }

  return { add, cancel };
}

export function formatTipTotal(amount: string, count: number) {
  // 連打中はコントラクトを照会せず、設定金額の小数桁数で計算する。
  const decimals = amount.split(".")[1]?.length ?? 0;
  const unit = v.safeParse(tipAmount(decimals), amount);
  return unit.success ? formatUnits(unit.output * BigInt(count), decimals) : undefined;
}

export function tipAmount(decimals: number) {
  return v.pipe(
    decimalAmount,
    v.check(
      (value) => (value.split(".")[1]?.length ?? 0) <= decimals,
      "金額の小数桁数が多すぎます。",
    ),
    v.transform((value) => parseUnits(value, decimals)),
    v.minValue(1n, "金額は 0 より大きくしてください。"),
  );
}

export function hasTipTransfer(
  receipt: TransactionReceipt,
  token: Address,
  from: Address,
  to: Address,
  value: bigint,
): boolean {
  if (receipt.status !== "success") return false;
  return parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: receipt.logs }).some(
    (log) =>
      log.address.toLowerCase() === token.toLowerCase() &&
      log.args.from.toLowerCase() === from.toLowerCase() &&
      log.args.to.toLowerCase() === to.toLowerCase() &&
      log.args.value === value,
  );
}

function walletRejectionCode(error: unknown) {
  const seen = new Set<object>();
  let current = error;
  while (typeof current === "object" && current !== null && !seen.has(current)) {
    seen.add(current);
    const value = current as { code?: unknown; name?: unknown; cause?: unknown };
    if (value.code === 4001 || value.code === 5000) return value.code;
    if (value.name === "UserRejectedRequestError") return 4001;
    current = value.cause;
  }
}

export async function tipRequestError(error: unknown, getPolBalance: () => Promise<bigint>) {
  const code = walletRejectionCode(error);
  if (!code) return error instanceof Error ? error.message : "送金に失敗しました。";

  const balance = await getPolBalance().catch(() => undefined);
  const hint =
    balance === 0n
      ? "送金元の Polygon 残高は 0 POL です。ウォレットの手数料サポートが適用されない場合は POL が必要です。"
      : "";
  return `ウォレットが送金依頼を拒否しました（${code}）。${hint}再試行する前に、ウォレットの取引履歴で送金状況を確認してください。`;
}
