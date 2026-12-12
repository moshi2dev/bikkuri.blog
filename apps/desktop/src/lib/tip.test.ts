import { expect, test, vi } from "vite-plus/test";
import { encodeEventTopics, erc20Abi, toHex, type TransactionReceipt } from "viem";
import * as v from "valibot";
import {
  hasTipTransfer,
  positiveTipValue,
  tipAmount,
  tipRequestError,
  tipSettings,
  walletConnectProjectId,
} from "./tip";

const token = "0x1111111111111111111111111111111111111111";
const from = "0x2222222222222222222222222222222222222222";
const to = "0x3333333333333333333333333333333333333333";
const value = 10n * 10n ** 18n;

test("validates tip addresses and decimal amounts", () => {
  const settings = { token, recipient: to, amount: "10.25" };
  expect(v.safeParse(tipSettings, settings).success).toBe(true);
  for (const invalid of ["", "01", "00.1", "-1", "+1", ".5", "1.", "1e2"]) {
    expect(v.safeParse(tipSettings, { ...settings, amount: invalid }).success).toBe(false);
  }
  for (const amount of ["0", "0.1", "10", "10.25"]) {
    expect(v.safeParse(tipSettings, { ...settings, amount }).success).toBe(true);
  }
  for (const invalid of [undefined, "invalid", "0x0000000000000000000000000000000000000000"]) {
    expect(v.safeParse(tipSettings, { ...settings, token: invalid }).success).toBe(false);
    expect(v.safeParse(tipSettings, { ...settings, recipient: invalid }).success).toBe(false);
  }
  expect(v.safeParse(tipAmount(2), "10.25").success).toBe(true);
  expect(v.safeParse(tipAmount(1), "10.25").success).toBe(false);
  expect(v.safeParse(positiveTipValue, 0n).success).toBe(false);
  expect(v.safeParse(positiveTipValue, 1n).success).toBe(true);
  expect(v.safeParse(walletConnectProjectId, "").success).toBe(false);
  expect(v.safeParse(walletConnectProjectId, "project-id").success).toBe(true);
});

test("returns Japanese validation messages", () => {
  expect(() => v.parse(tipSettings, { token, recipient: to, amount: "invalid" })).toThrow(
    "投げ銭の設定を確認してください。",
  );
  expect(() => v.parse(tipSettings, { token: undefined, recipient: to, amount: "1" })).toThrow(
    "投げ銭の設定を確認してください。",
  );
  expect(() => v.parse(tipAmount(1), "10.25")).toThrow("金額の小数桁数が多すぎます。");
  expect(() => v.parse(positiveTipValue, 0n)).toThrow("金額は 0 より大きくしてください。");
  expect(() => v.parse(walletConnectProjectId, undefined)).toThrow(
    "WalletConnect の Project ID を確認してください。",
  );
});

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
