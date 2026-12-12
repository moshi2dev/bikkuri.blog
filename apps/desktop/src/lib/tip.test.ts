import { expect, test } from "vite-plus/test";
import { encodeEventTopics, erc20Abi, toHex, type TransactionReceipt } from "viem";
import { hasTipTransfer, isWalletRejection } from "./tip";

const token = "0x1111111111111111111111111111111111111111";
const from = "0x2222222222222222222222222222222222222222";
const to = "0x3333333333333333333333333333333333333333";
const value = 10n * 10n ** 18n;

test("verifies the confirmed token transfer and its details", () => {
  const receipt = {
    status: "success",
    logs: [
      {
        address: token,
        topics: encodeEventTopics({ abi: erc20Abi, eventName: "Transfer", args: { from, to } }),
        data: toHex(value, { size: 32 }),
      },
    ],
  } as unknown as TransactionReceipt;
  expect(hasTipTransfer(receipt, token, from, to, value)).toBe(true);
  expect(hasTipTransfer(receipt, token, from, to, value + 1n)).toBe(false);
  expect(hasTipTransfer({ ...receipt, status: "reverted" }, token, from, to, value)).toBe(false);
});

test("recognizes wallet rejections wrapped by contract errors", () => {
  expect(isWalletRejection({ cause: { cause: { code: 4001 } } })).toBe(true);
  expect(isWalletRejection({ code: 5000 })).toBe(true);
  expect(isWalletRejection({ cause: { code: -32603 } })).toBe(false);
});
