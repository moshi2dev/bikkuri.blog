import {
  erc20Abi,
  encodeFunctionData,
  isAddressEqual,
  zeroHash,
  formatUnits,
  isAddress,
  parseEventLogs,
  parseUnits,
  zeroAddress,
  type Address,
  type Hex,
  type TransactionReceipt,
} from "viem";
import { bikkuriBangAbi } from "./bikkuriBangAbi";
import { anvil, polygon, polygonAmoy } from "viem/chains";
import * as v from "valibot";

export function tipChain(network: string | undefined, dev: boolean) {
  switch (network) {
    case "amoy":
      return polygonAmoy;
    case "anvil":
      return dev ? anvil : polygon;
    case "polygon":
    case "":
    case undefined:
      return polygon;
    default:
      return undefined;
  }
}

export const tipAddress = v.custom<Address>(
  (value) => typeof value === "string" && isAddress(value) && value !== zeroAddress,
);

export const tipDeploymentBlock = v.pipe(
  v.string(),
  v.regex(/^[1-9]\d*$/),
  v.transform((value) => BigInt(value)),
);

const decimalAmount = v.pipe(v.string(), v.regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/));

export const tipSettings = v.object({
  recipient: tipAddress,
  token: tipAddress,
  bang: tipAddress,
  amount: decimalAmount,
});

export const walletConnectProjectId = v.pipe(v.string(), v.minLength(1));

// 前回のセッションが保存されていると、モーダルを出さずにその口座へ接続してしまうため、
// 接続ボタンでは必ず切断してから選び直してもらう。
export async function connectWalletSession(provider: {
  session?: unknown;
  disconnect(): Promise<void>;
  connect(): Promise<void>;
}) {
  if (provider.session) await provider.disconnect();
  await provider.connect();
}

export const bangPrices = [
  { name: "青", color: "#2563eb", amount: "10" },
  { name: "黄色", color: "#eab308", amount: "30" },
  { name: "オレンジ", color: "#ea580c", amount: "50" },
  { name: "紫", color: "#9333ea", amount: "100" },
] as const;

export function formatTipTotal(amounts: ReadonlyMap<string, number>) {
  // 連打中はコントラクトを照会せず、各単価を共通の最小単位に変換する。
  let decimals = 0;
  for (const amount of amounts.keys()) {
    decimals = Math.max(decimals, amount.split(".")[1]?.length ?? 0);
  }
  let total = 0n;
  for (const [amount, count] of amounts) {
    const unit = v.safeParse(tipAmount(decimals), amount);
    if (!unit.success) return undefined;
    total += unit.output * BigInt(count);
  }
  return formatUnits(total, decimals);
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

const message = "送金者の nostr 公開鍵を確認できませんでした。";
export const tipSenderPubkey = v.pipe(
  v.string(message),
  v.regex(/^[0-9a-f]{64}$/, message),
  v.transform((value) => `0x${value}` as const),
  v.notValue(zeroHash, message),
);

type TipBatch = { senderPubkey: Hex; articleKey: Hex; unitAmount: bigint; count: bigint };

export function tipCalls(
  token: Address,
  bang: Address,
  recipient: Address,
  allowance: bigint,
  { senderPubkey, articleKey, unitAmount, count }: TipBatch,
) {
  const amount = unitAmount * count;
  const approvals = allowance >= amount ? [] : allowance === 0n ? [amount] : [0n, amount];
  return [
    ...approvals.map((value) => ({
      to: token,
      data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [bang, value] }),
    })),
    {
      to: bang,
      data: encodeFunctionData({
        abi: bikkuriBangAbi,
        functionName: "tipWithCount",
        args: [recipient, unitAmount, count, senderPubkey, articleKey],
      }),
    },
  ];
}

export function tipTransfers(receipt: TransactionReceipt, token: Address, bang: Address) {
  if (receipt.status !== "success") return [];
  const logs = parseEventLogs({
    abi: [...erc20Abi, ...bikkuriBangAbi],
    eventName: ["Transfer", "Tipped", "TipBatchRecorded"],
    logs: receipt.logs.filter(
      (log) =>
        !log.removed &&
        log.transactionHash === receipt.transactionHash &&
        log.blockHash === receipt.blockHash,
    ),
  });
  // tipWithCount は Transfer → Tipped → TipBatchRecorded の順。別の送金のログを流用しない。
  return logs.flatMap((batch, i) => {
    const tipped = logs[i - 1];
    const transfer = logs[i - 2];
    if (
      batch.eventName !== "TipBatchRecorded" ||
      tipped?.eventName !== "Tipped" ||
      transfer?.eventName !== "Transfer"
    )
      return [];
    const { sender, recipient, articleEventId, unitAmount, count } = batch.args;
    const value = unitAmount * count;
    if (
      !isAddressEqual(batch.address, bang) ||
      !isAddressEqual(tipped.address, bang) ||
      !isAddressEqual(transfer.address, token) ||
      !isAddressEqual(tipped.args.sender, sender) ||
      !isAddressEqual(transfer.args.from, sender) ||
      !isAddressEqual(tipped.args.recipient, recipient) ||
      !isAddressEqual(transfer.args.to, recipient) ||
      tipped.args.articleEventId !== articleEventId ||
      tipped.args.amount !== value ||
      transfer.args.value !== value ||
      count === 0n
    )
      return [];
    return [{ ...batch.args, logIndex: batch.logIndex, senderPubkey: tipped.args.senderPubkey }];
  });
}

export function hasTipTransfer(
  receipt: TransactionReceipt,
  token: Address,
  bang: Address,
  from: Address,
  to: Address,
  { senderPubkey, articleKey, unitAmount, count }: TipBatch,
): boolean {
  return tipTransfers(receipt, token, bang).some(
    (tip) =>
      isAddressEqual(tip.sender, from) &&
      isAddressEqual(tip.recipient, to) &&
      tip.senderPubkey === senderPubkey &&
      tip.articleEventId === articleKey &&
      tip.unitAmount === unitAmount &&
      tip.count === count,
  );
}

export function walletRejectionCode(error: unknown) {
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

export async function tipRequestError(
  error: unknown,
  getPolBalance: () => Promise<bigint>,
  network = "Polygon",
) {
  const code = walletRejectionCode(error);
  if (!code) return error instanceof Error ? error.message : "送金に失敗しました。";

  const balance = await getPolBalance().catch(() => undefined);
  const hint =
    balance === 0n
      ? `送金元の ${network} 残高は 0 POL です。ウォレットの手数料サポートが適用されない場合は POL が必要です。`
      : "";
  return `ウォレットが送金依頼を拒否しました（${code}）。${hint}再試行する前に、ウォレットの取引履歴で送金状況を確認してください。`;
}
