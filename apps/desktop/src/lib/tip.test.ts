import { expect, test, vi } from "vite-plus/test";
import {
  decodeFunctionData,
  zeroHash,
  encodeAbiParameters,
  encodeEventTopics,
  erc20Abi,
  toHex,
  type Address,
  type TransactionReceipt,
} from "viem";
import { tipBreakdown } from "./tipHistory";
import { bikkuriBangAbi } from "./bikkuriBangAbi";
import * as v from "valibot";
import {
  connectWalletSession,
  formatTipTotal,
  hasTipTransfer,
  tipAmount,
  tipSenderPubkey,
  tipRequestError,
  tipSettings,
  tipCalls,
  tipChain,
  tipDeploymentBlock,
  walletConnectProjectId,
} from "./tip";

const token = "0x1111111111111111111111111111111111111111";
const bang = "0x4444444444444444444444444444444444444444";
const from = "0x2222222222222222222222222222222222222222";
const to = "0x3333333333333333333333333333333333333333";
const unitAmount = 10n * 10n ** 18n;
const count = 2n;
const value = unitAmount * count;
const senderPubkey = `0x${"12".repeat(32)}` as const;
const articleEventId = `0x${"34".repeat(32)}` as const;
const metadata = { senderPubkey, articleKey: articleEventId };
const batch = { ...metadata, unitAmount, count };

test.each([true, false])("接続先を判定し、未知の値では送金しない（開発モード %s）", (dev) => {
  expect(tipChain("amoy", dev)?.id).toBe(80002);
  expect(tipChain("polygon", dev)?.id).toBe(137);
  expect(tipChain(undefined, dev)?.id).toBe(137);
  expect(tipChain("", dev)?.id).toBe(137);
  expect(tipChain("anvil", dev)?.id).toBe(dev ? 31337 : 137);
  expect(tipChain("amoyy", dev)).toBeUndefined();
});

test("デプロイブロックの空欄や不正値を探索開始位置に使わない", () => {
  expect(v.parse(tipDeploymentBlock, "55776848")).toBe(55_776_848n);
  for (const invalid of [undefined, "", " ", "0", "-1", "1.5", "0xff"]) {
    expect(v.safeParse(tipDeploymentBlock, invalid).success).toBe(false);
  }
});

test("色を混ぜた連打中の合計金額を小数の丸め誤差なく表示する", () => {
  expect(
    formatTipTotal(
      new Map([
        ["10", 2],
        ["30", 3],
        ["100", 1],
      ]),
    ),
  ).toBe("210");
  expect(
    formatTipTotal(
      new Map([
        ["0.1", 3],
        ["0.000000000000000001", 3],
      ]),
    ),
  ).toBe("0.300000000000000003");
  expect(formatTipTotal(new Map([["invalid", 2]]))).toBeUndefined();
});

test("投げ銭のアドレスと金額の小数桁数を検証する", () => {
  const settings = { token, bang, recipient: to, amount: "10.25" };
  expect(v.safeParse(tipSettings, settings).success).toBe(true);
  for (const invalid of ["", "01", "00.1", "-1", "+1", ".5", "1.", "1e2"]) {
    expect(v.safeParse(tipSettings, { ...settings, amount: invalid }).success).toBe(false);
  }
  for (const amount of ["0", "0.1", "10", "10.25"]) {
    expect(v.safeParse(tipSettings, { ...settings, amount }).success).toBe(true);
  }
  for (const invalid of [undefined, "invalid", "0x0000000000000000000000000000000000000000"]) {
    expect(v.safeParse(tipSettings, { ...settings, bang: invalid }).success).toBe(false);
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

test("送金者の nostr 公開鍵を bytes32 に変換し、不正な値を拒否する", () => {
  expect(v.parse(tipSenderPubkey, senderPubkey.slice(2))).toBe(senderPubkey);
  for (const invalid of ["", "x".repeat(64), "a".repeat(63), zeroHash.slice(2)]) {
    expect(v.safeParse(tipSenderPubkey, invalid).success).toBe(false);
  }
});

test("既存の枠が不足した場合だけ合計額を承認し、単価と回数を送金に渡す", () => {
  for (const [limit, expected] of [
    [0n, [value]],
    [1n, [0n, value]],
    [value, []],
    [value + 1n, []],
  ] as const) {
    const calls = tipCalls(token, bang, to, limit, batch);
    const tip = calls.pop()!;
    expect(tip.to).toBe(bang);
    expect(decodeFunctionData({ abi: bikkuriBangAbi, data: tip.data })).toEqual({
      functionName: "tipWithCount",
      args: [to, unitAmount, count, senderPubkey, articleEventId],
    });
    expect(calls.map((call) => decodeFunctionData({ abi: erc20Abi, data: call.data }))).toEqual(
      expected.map((amount) => ({ functionName: "approve", args: [bang, amount] })),
    );
  }
});

function tipReceipt(transactionHash = toHex(1), price = unitAmount, transferTo: Address = to) {
  const value = price * count;
  return {
    status: "success",
    transactionHash,
    blockHash: zeroHash,
    logs: [
      {
        address: token,
        topics: encodeEventTopics({
          abi: erc20Abi,
          eventName: "Transfer",
          args: { from, to: transferTo },
        }),
        data: toHex(value, { size: 32 }),
      },
      {
        address: bang,
        topics: encodeEventTopics({
          abi: bikkuriBangAbi,
          eventName: "Tipped",
          args: { sender: from, recipient: to, articleEventId },
        }),
        data: encodeAbiParameters(
          [{ type: "uint256" }, { type: "bytes32" }],
          [value, senderPubkey],
        ),
      },
      {
        address: bang,
        topics: encodeEventTopics({
          abi: bikkuriBangAbi,
          eventName: "TipBatchRecorded",
          args: { sender: from, recipient: to, articleEventId },
        }),
        data: encodeAbiParameters([{ type: "uint256" }, { type: "uint256" }], [price, count]),
      },
    ].map((log, logIndex) => ({ ...log, transactionHash, blockHash: zeroHash, logIndex })),
  } as unknown as TransactionReceipt;
}

test("確定したトークン送金の内容が依頼と一致するか確認する", () => {
  const receipt = tipReceipt();
  const verify = (record = receipt, expectedBang: Address = bang, expected = batch) =>
    hasTipTransfer(record, token, expectedBang, from, to, expected);

  expect(verify()).toBe(true);
  for (const missingLog of receipt.logs) {
    expect(verify({ ...receipt, logs: receipt.logs.filter((log) => log !== missingLog) })).toBe(
      false,
    );
  }
  expect(verify(receipt, token)).toBe(false);
  expect(verify(receipt, bang, { ...batch, unitAmount: value, count: 1n })).toBe(false);
  expect(verify(receipt, bang, { ...batch, senderPubkey: articleEventId })).toBe(false);
  expect(verify(receipt, bang, { ...batch, articleKey: senderPubkey })).toBe(false);
  expect(verify({ ...receipt, status: "reverted" })).toBe(false);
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

const target = { token, bang, recipient: to, articleKey: articleEventId, decimals: 18 } as const;

test("同じ記事の複数取引と同一取引の別ログを合算し、重複と規定外単価を除く", async () => {
  const first = tipReceipt();
  const second = tipReceipt(toHex(2));
  const orange = tipReceipt(second.transactionHash, unitAmount * 5n);
  const legacy = tipReceipt(toHex(3), unitAmount / 2n);
  second.logs.push(...orange.logs.map((log) => ({ ...log, logIndex: log.logIndex + 3 })));
  second.logs.push(...second.logs);
  const transactions = new Map(
    [first, second, legacy].map((r) => [
      r.transactionHash,
      new Map(r.logs.map((log) => [log.logIndex, r.blockHash])),
    ]),
  );
  const getReceipt = vi.fn(async (hash) =>
    [first, second, legacy].find((r) => r.transactionHash === hash)!,
  );
  const { colors, total } = await tipBreakdown(transactions, getReceipt, target);
  expect(getReceipt).toHaveBeenCalledTimes(3);
  expect(total).toBe(6n);
  expect(colors.map(({ name, count }) => [name, count])).toEqual([
    ["青", 4n],
    ["オレンジ", 2n],
  ]);
});

test("異なる記事・送金先・コントラクト・失敗・移転額不一致・別ログは集計しない", async () => {
  const receipt = tipReceipt();
  const transactions = new Map([[receipt.transactionHash, new Map([[2, receipt.blockHash]])]]);
  const check = async (
    record = receipt,
    overrides: Partial<Parameters<typeof tipBreakdown>[2]> = {},
  ) =>
    expect(
      await tipBreakdown(transactions, async () => record, { ...target, ...overrides }),
    ).toEqual({ total: 0n, colors: [] });
  await check(receipt, { articleKey: senderPubkey });
  await check(receipt, { recipient: from });
  await check(receipt, { token: bang });
  await check(receipt, { bang: token });
  await check({ ...receipt, status: "reverted" });
  await check({ ...receipt, blockHash: senderPubkey });
  await check({ ...receipt, transactionHash: senderPubkey });
  const [transfer, tipped, recorded] = receipt.logs;
  await check({ ...receipt, logs: [transfer, tipped, { ...recorded, logIndex: 3 }] });
  await check(tipReceipt(receipt.transactionHash, unitAmount, bang));
  await check({ ...receipt, logs: [transfer, tipped, { ...recorded, removed: true }] });
  await check({
    ...receipt,
    logs: [{ ...transfer, data: toHex(1n, { size: 32 }) }, tipped, recorded],
  });
  await check({
    ...receipt,
    logs: [transfer, tipped, { ...recorded, logIndex: 1 }, tipped, recorded],
  });
});

test("保存済みのセッションがあれば切断してから接続し、モーダルを表示させる", async () => {
  const calls: string[] = [];
  const provider = {
    session: {},
    disconnect: vi.fn(async () => {
      calls.push("disconnect");
      provider.session = undefined;
    }),
    connect: vi.fn(async () => {
      calls.push("connect");
    }),
  } as { session?: object; disconnect(): Promise<void>; connect(): Promise<void> };
  await connectWalletSession(provider);
  expect(calls).toEqual(["disconnect", "connect"]);

  calls.length = 0;
  await connectWalletSession(provider);
  expect(calls).toEqual(["connect"]);
});
