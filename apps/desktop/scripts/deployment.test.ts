import { expect, test } from "vite-plus/test";
import { zeroHash, type PublicClient } from "viem";
import { polygon, polygonAmoy } from "viem/chains";
import {
  bangDeployment,
  deploymentChain,
  productionToken,
  updateAddresses,
  verifyDeployment,
} from "./deployment.ts";

const mock = "0x1111111111111111111111111111111111111111";
const bang = "0x2222222222222222222222222222222222222222";
const account = "0x3333333333333333333333333333333333333333";
const input = bangDeployment("0x1234", mock);

test("本番の通貨は共有設定から読み、アドレスとコードの存在を確認する", async () => {
  const env = `VITE_JPYC_CONTRACT_ADDRESS=${account}\nVITE_AMOY_MOCK_JPYC_ADDRESS=${mock}`;
  const client = { getCode: async () => "0x1234" as const };
  await expect(productionToken(env, client)).resolves.toBe(account);
  await expect(productionToken("VITE_JPYC_CONTRACT_ADDRESS=bad", client)).rejects.toThrow();
  await expect(productionToken("", client)).rejects.toThrow();
  await expect(productionToken(env, { getCode: async () => undefined })).rejects.toThrow();
});

test("デプロイ先は明示した 1 つのネットワークに限る", () => {
  expect(deploymentChain(["polygon"]).id).toBe(137);
  expect(deploymentChain(["amoy"]).id).toBe(80002);
  for (const args of [[], ["mainnet"], ["amoy", "polygon"], ["polygon", "--dry-run"]])
    expect(() => deploymentChain(args)).toThrow();
});

test("本番のデプロイで変更するのは BikkuriBang のアドレスだけ", () => {
  const env = `VITE_JPYC_CONTRACT_ADDRESS=${account}\nVITE_BIKKURI_BANG_ADDRESS=old\nVITE_AMOY_MOCK_JPYC_ADDRESS=${mock}\nVITE_AMOY_BIKKURI_BANG_ADDRESS=${account}\n`;
  expect(updateAddresses(env, polygon, account, bang)).toBe(env.replace("old", bang));
  expect(() => updateAddresses("", polygon, account, bang)).toThrow();
});

test("Amoy のアドレス更新時に本番の 2 アドレスと改行を維持する", () => {
  const production = `VITE_JPYC_CONTRACT_ADDRESS=${account}\r\nVITE_BIKKURI_BANG_ADDRESS=0x4444444444444444444444444444444444444444\r\n`;
  const env =
    production + "VITE_AMOY_MOCK_JPYC_ADDRESS=\r\n# keep\r\nVITE_AMOY_BIKKURI_BANG_ADDRESS=old\r\n";
  expect(updateAddresses(env, polygonAmoy, mock, bang)).toBe(
    production +
      `VITE_AMOY_MOCK_JPYC_ADDRESS=${mock}\r\n# keep\r\nVITE_AMOY_BIKKURI_BANG_ADDRESS=${bang}\r\n`,
  );
  for (const invalid of ["", env + env])
    expect(() => updateAddresses(invalid, polygonAmoy, mock, bang)).toThrow();
});

test.each([polygonAmoy, polygon])(
  "$name のデプロイ取引と token() が一致した場合だけ採用する",
  async (chain) => {
    expect(input).toBe("0x1234" + "0".repeat(24) + mock.slice(2));
    const tx = { from: account, input, value: 0n, to: null };
    const receipt = { status: "success", contractAddress: bang, transactionHash: zeroHash };
    const verify = (overrides = {}) =>
      verifyDeployment(
        {
          getChainId: async () => chain.id,
          waitForTransactionReceipt: async () => receipt,
          getTransaction: async () => tx,
          getCode: async () => "0x1234",
          readContract: async () => mock,
          ...overrides,
        } as unknown as PublicClient,
        chain,
        zeroHash,
        account,
        input,
        mock,
      );
    await expect(verify()).resolves.toBe(bang);
    for (const change of [
      { getChainId: async () => (chain.id === 137 ? 80002 : 137) },
      { waitForTransactionReceipt: async () => ({ ...receipt, status: "reverted" }) },
      { getTransaction: async () => ({ ...tx, from: mock }) },
      { getTransaction: async () => ({ ...tx, input: "0x" }) },
      { getCode: async () => undefined },
      { readContract: async () => bang },
    ])
      await expect(verify(change)).rejects.toThrow();
  },
);
