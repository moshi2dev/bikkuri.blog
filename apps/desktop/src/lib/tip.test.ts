import { expect, test, vi } from "vite-plus/test";
import { encodeEventTopics, erc20Abi, toHex, type TransactionReceipt } from "viem";
import * as v from "valibot";
import {
  createTipBatch,
  formatTipTotal,
  hasTipTransfer,
  tipAmount,
  tipRequestError,
  tipSettings,
  walletConnectProjectId,
} from "./tip";

const token = "0x1111111111111111111111111111111111111111";
const from = "0x2222222222222222222222222222222222222222";
const to = "0x3333333333333333333333333333333333333333";
const value = 10n * 10n ** 18n;

test("最後に押してから 1.5 秒後に合計額を一度だけ送り、次の送金は 1 回分から始める", () => {
  vi.useFakeTimers();
  try {
    const send = vi.fn();
    const batch = createTipBatch((count) => send(v.parse(tipAmount(2), "10.25") * BigInt(count)));
    expect(batch.add()).toBe(1);
    vi.advanceTimersByTime(400);
    expect(batch.add()).toBe(2);
    vi.advanceTimersByTime(400);
    expect(batch.add()).toBe(3);
    vi.advanceTimersByTime(1499);
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(send.mock.calls).toEqual([[3075n]]);

    expect(batch.add()).toBe(1);
    vi.advanceTimersByTime(1500);
    expect(send.mock.calls).toEqual([[3075n], [1025n]]);
  } finally {
    vi.useRealTimers();
  }
});

test("取り消した分は送金せず、次の連打にも含めない", () => {
  vi.useFakeTimers();
  try {
    const send = vi.fn();
    const batch = createTipBatch(send);
    batch.add();
    batch.add();
    batch.cancel();
    vi.advanceTimersByTime(1500);
    expect(send).not.toHaveBeenCalled();
    expect(batch.add()).toBe(1);
    vi.advanceTimersByTime(1500);
    expect(send.mock.calls).toEqual([[1]]);
  } finally {
    vi.useRealTimers();
  }
});

test("連打中の合計金額を小数の丸め誤差なく表示する", () => {
  expect(formatTipTotal("0.1", 3)).toBe("0.3");
  expect(formatTipTotal("10", 12)).toBe("120");
  expect(formatTipTotal("0.000000000000000001", 3)).toBe("0.000000000000000003");
  expect(formatTipTotal("invalid", 2)).toBeUndefined();
});

test("投げ銭のアドレスと金額の小数桁数を検証する", () => {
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
  expect(v.safeParse(walletConnectProjectId, "").success).toBe(false);
  expect(v.safeParse(walletConnectProjectId, "project-id").success).toBe(true);
});

test("小数桁数を検証して投げ銭の金額を最小単位に変換する", () => {
  const schema = tipAmount(2);
  expect(v.parse(schema, "10.25")).toBe(1025n);
  expect(v.parse(schema, "0.01")).toBe(1n);
  expect(() => v.parse(schema, "0.001")).toThrow("金額の小数桁数が多すぎます。");
  expect(() => v.parse(schema, "0.00")).toThrow("金額は 0 より大きくしてください。");
});

test("確定したトークン送金の内容が依頼と一致するか確認する", () => {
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

test("送金拒否後に POL 残高がゼロなら原因を断定せずに残高を伝える", async () => {
  const message = await tipRequestError({ cause: { cause: { code: 4001 } } }, async () => 0n);
  expect(message).toContain("4001");
  expect(message).toContain("0 POL");
  expect(message).toContain("取引履歴");
});

test("POL 残高がある場合や残高の取得に失敗した場合は元の拒否内容を伝える", async () => {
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

test("送金拒否以外のエラーは残高を確認せずにそのまま返す", async () => {
  const balance = vi.fn(async () => 0n);
  expect(await tipRequestError(new Error("offline"), balance)).toBe("offline");
  expect(balance).not.toHaveBeenCalled();
});
