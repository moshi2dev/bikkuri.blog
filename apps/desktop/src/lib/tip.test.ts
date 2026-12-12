import { expect, test, vi } from "vite-plus/test";
import { encodeEventTopics, erc20Abi, toHex, type TransactionReceipt } from "viem";
import { hasTipTransfer, tipRequestError } from "./tip";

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

test("reports zero POL after a rejected transfer without assuming the reason", async () => {
  const message = await tipRequestError({ cause: { cause: { code: 4001 } } }, async () => 0n);
  expect(message).toContain("4001");
  expect(message).toContain("0 POL");
  expect(message).toContain("取引履歴");
});

test("preserves the rejection when POL is available or the balance lookup fails", async () => {
  for (const balance of [
    async () => 1n,
    async () => {
      throw new Error("offline");
    },
  ]) {
    const message = await tipRequestError({ code: 5000 }, balance);
    expect(message).toContain("5000");
    expect(message).toContain("取引履歴");
    expect(message).not.toContain("0 POL");
  }
});

test("passes through other errors without checking the balance", async () => {
  const balance = vi.fn(async () => 0n);
  expect(await tipRequestError(new Error("offline"), balance)).toBe("offline");
  expect(balance).not.toHaveBeenCalled();
});
