import { erc20Abi, parseEventLogs, type Address, type TransactionReceipt } from "viem";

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

export function isWalletRejection(error: unknown): boolean {
  const seen = new Set<object>();
  let current = error;
  while (typeof current === "object" && current !== null && !seen.has(current)) {
    seen.add(current);
    const value = current as { code?: unknown; name?: unknown; cause?: unknown };
    if (value.code === 4001 || value.code === 5000 || value.name === "UserRejectedRequestError") {
      return true;
    }
    current = value.cause;
  }
  return false;
}
