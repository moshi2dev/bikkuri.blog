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
