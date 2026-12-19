import { expect, test } from "vite-plus/test";
import { zeroHash, type PublicClient } from "viem";
import { polygon, polygonAmoy } from "viem/chains";
import {
  bangDeployment,
  deploymentChain,
  deploymentToken,
  updateBangDeployment,
  verifyDeployment,
} from "./deployment.ts";

const amoyToken = "0x1111111111111111111111111111111111111111";
const bang = "0x2222222222222222222222222222222222222222";
const account = "0x3333333333333333333333333333333333333333";
const input = bangDeployment("0x1234", amoyToken);

test.each([polygonAmoy, polygon])(
  "$name の JPYC だけを読み込み、他方のアドレスで代用しない",
  async (chain) => {
    const env = `VITE_JPYC_CONTRACT_ADDRESS=${account}\nVITE_AMOY_JPYC_ADDRESS=${amoyToken}`;
    const client = { getCode: async () => "0x1234" as const };
    const key = chain.id === 137 ? "VITE_JPYC_CONTRACT_ADDRESS" : "VITE_AMOY_JPYC_ADDRESS";
    await expect(deploymentToken(env, chain, client)).resolves.toBe(
      chain.id === 137 ? account : amoyToken,
    );
    for (const invalid of [env.replace(key, "OTHER"), env + "\n" + env, key + "=bad", key + "="])
      await expect(deploymentToken(invalid, chain, client)).rejects.toThrow();
    await expect(deploymentToken(env, chain, { getCode: async () => undefined })).rejects.toThrow();
  },
);

test("デプロイ先は明示した 1 つのネットワークに限る", () => {
  expect(deploymentChain(["polygon"]).id).toBe(137);
  expect(deploymentChain(["amoy"]).id).toBe(80002);
  for (const args of [[], ["mainnet"], ["amoy", "polygon"], ["polygon", "--dry-run"]])
    expect(() => deploymentChain(args)).toThrow();
});

test("本番のデプロイで BikkuriBang のアドレスと開始ブロックを更新する", () => {
  const env = `VITE_JPYC_CONTRACT_ADDRESS=${account}\nVITE_BIKKURI_BANG_ADDRESS=old\nVITE_BIKKURI_BANG_DEPLOY_BLOCK=1\nVITE_AMOY_BIKKURI_BANG_DEPLOY_BLOCK=2\nVITE_AMOY_JPYC_ADDRESS=${amoyToken}\nVITE_AMOY_BIKKURI_BANG_ADDRESS=${account}\n`;
  expect(updateBangDeployment(env, polygon, bang, 123n)).toBe(
    env.replace("old", bang).replace("BLOCK=1", "BLOCK=123"),
  );
  expect(() => updateBangDeployment("", polygon, bang, 123n)).toThrow();
});

test("Amoy の BikkuriBang だけを更新し、両ネットワークの JPYC と改行を保持する", () => {
  const env = `VITE_JPYC_CONTRACT_ADDRESS=${account}\r\nVITE_BIKKURI_BANG_ADDRESS=${account}\r\nVITE_AMOY_JPYC_ADDRESS=${amoyToken}\r\n# keep\r\nVITE_AMOY_BIKKURI_BANG_ADDRESS=old\r\nVITE_AMOY_BIKKURI_BANG_DEPLOY_BLOCK=1\r\n`;
  expect(updateBangDeployment(env, polygonAmoy, bang, 123n)).toBe(
    env.replace("old", bang).replace("BLOCK=1", "BLOCK=123"),
  );
  for (const invalid of ["", env + env, env.replace("DEPLOY_BLOCK", "OTHER")])
    expect(() => updateBangDeployment(invalid, polygonAmoy, bang, 123n)).toThrow();
});

test.each([polygonAmoy, polygon])(
  "$name のデプロイ取引と token() が一致した場合だけ採用する",
  async (chain) => {
    expect(input).toBe("0x1234" + "0".repeat(24) + amoyToken.slice(2));
    const tx = { from: account, input, value: 0n, to: null };
    const receipt = {
      status: "success",
      contractAddress: bang,
      transactionHash: zeroHash,
      blockNumber: 123n,
    };
    const verify = (overrides = {}) =>
      verifyDeployment(
        {
          getChainId: async () => chain.id,
          waitForTransactionReceipt: async () => receipt,
          getTransaction: async () => tx,
          getCode: async () => "0x1234",
          readContract: async () => amoyToken,
          ...overrides,
        } as unknown as PublicClient,
        chain,
        zeroHash,
        account,
        input,
        amoyToken,
      );
    await expect(verify()).resolves.toEqual({ address: bang, blockNumber: 123n });
    for (const change of [
      { getChainId: async () => (chain.id === 137 ? 80002 : 137) },
      { waitForTransactionReceipt: async () => ({ ...receipt, status: "reverted" }) },
      { getTransaction: async () => ({ ...tx, from: amoyToken }) },
      { getTransaction: async () => ({ ...tx, input: "0x" }) },
      { getCode: async () => undefined },
      { readContract: async () => bang },
    ])
      await expect(verify(change)).rejects.toThrow();
  },
);
