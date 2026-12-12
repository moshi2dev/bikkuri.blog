import { expect, test, vi } from "vite-plus/test";
import { getContractAddress } from "viem";
import { connectAnvil, mockJpyc } from "./anvil";

const sender = "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266";

test("uses the first contract deployed by Anvil's first account", () => {
  expect(mockJpyc).toBe(getContractAddress({ from: sender, nonce: 0n }));
});

test("explains how to recover when Anvil is offline", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Load failed")));
  try {
    await expect(connectAnvil()).rejects.toThrow(
      /127\.0\.0\.1:8545.*vp run desktop#anvil:up.*CONTAINER_ENGINE=podman/,
    );
  } finally {
    vi.unstubAllGlobals();
  }
});

test("checks the local chain, deployment and unlocked accounts before connecting", async () => {
  const fetch = vi.fn(async (_url: string, { body }: { body: string }) => {
    const { id, method } = JSON.parse(body);
    return Response.json({ jsonrpc: "2.0", id, result: replies[method] });
  });
  const replies: Record<string, unknown> = {
    eth_chainId: "0x89",
    eth_getCode: "0x",
    eth_accounts: [],
  };
  vi.stubGlobal("fetch", fetch);
  try {
    await expect(connectAnvil()).rejects.toThrow("31337");
    replies.eth_chainId = "0x7a69";
    await expect(connectAnvil()).rejects.toThrow("デプロイ");
    replies.eth_getCode = "0x6000";
    await expect(connectAnvil()).rejects.toThrow("テスト口座");
    replies.eth_accounts = [sender];
    const wallet = await connectAnvil();
    expect(wallet.chain.id).toBe(31337);
    expect(fetch.mock.calls.every(([url]) => new URL(url).origin === "http://127.0.0.1:8545")).toBe(
      true,
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
