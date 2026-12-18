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

const decimalAmount = v.pipe(v.string(), v.regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/));

export const tipSettings = v.object({
  recipient: tipAddress,
  token: tipAddress,
  bang: tipAddress,
  amount: decimalAmount,
});

export const walletConnectProjectId = v.pipe(v.string(), v.minLength(1));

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

const nostrHex = (message: string) =>
  v.pipe(
    v.string(message),
    v.regex(/^[0-9a-f]{64}$/, message),
    v.transform((value) => `0x${value}` as const),
    v.notValue(zeroHash, message),
  );

export const tipArticleEventId = nostrHex("記事のイベント ID を確認できませんでした。");

export const tipMetadata = v.object({
  senderPubkey: nostrHex("送金者の nostr 公開鍵を確認できませんでした。"),
  articleEventId: tipArticleEventId,
});

type TipBatch = v.InferOutput<typeof tipMetadata> & { unitAmount: bigint; count: bigint };

export function tipCalls(
  token: Address,
  bang: Address,
  recipient: Address,
  allowance: bigint,
  { senderPubkey, articleEventId, unitAmount, count }: TipBatch,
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
        args: [recipient, unitAmount, count, senderPubkey, articleEventId],
      }),
    },
  ];
}

export function hasTipTransfer(
  receipt: TransactionReceipt,
  token: Address,
  bang: Address,
  from: Address,
  to: Address,
  { senderPubkey, articleEventId, unitAmount, count }: TipBatch,
): boolean {
  if (receipt.status !== "success") return false;
  const value = unitAmount * count;
  const tipped = parseEventLogs({
    abi: bikkuriBangAbi,
    eventName: "Tipped",
    logs: receipt.logs,
  }).some(
    ({ address, args }) =>
      isAddressEqual(address, bang) &&
      isAddressEqual(args.sender, from) &&
      isAddressEqual(args.recipient, to) &&
      args.amount === value &&
      args.senderPubkey === senderPubkey &&
      args.articleEventId === articleEventId,
  );
  return (
    tipped &&
    parseEventLogs({ abi: bikkuriBangAbi, eventName: "TipBatchRecorded", logs: receipt.logs }).some(
      ({ address, args }) =>
        isAddressEqual(address, bang) &&
        isAddressEqual(args.sender, from) &&
        isAddressEqual(args.recipient, to) &&
        args.articleEventId === articleEventId &&
        args.unitAmount === unitAmount &&
        args.count === count,
    ) &&
    parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: receipt.logs }).some(
      (log) =>
        log.address.toLowerCase() === token.toLowerCase() &&
        log.args.from.toLowerCase() === from.toLowerCase() &&
        log.args.to.toLowerCase() === to.toLowerCase() &&
        log.args.value === value,
    )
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
