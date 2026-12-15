import { expect, test } from "vite-plus/test";
import { zeroHash, type PublicClient } from "viem";
import { bangDeployment, updateAddresses, verifyDeployment } from "./amoy.ts";

const mock = "0x1111111111111111111111111111111111111111";
const bang = "0x2222222222222222222222222222222222222222";
const account = "0x3333333333333333333333333333333333333333";
const input = bangDeployment("0x1234", mock);

test("Amoy のアドレス更新時に本番の 2 アドレスと改行を維持する", () => {
  const production = `VITE_JPYC_CONTRACT_ADDRESS=${account}\r\nVITE_BIKKURI_BANG_ADDRESS=0x4444444444444444444444444444444444444444\r\n`;
  const env =
    production + "VITE_AMOY_MOCK_JPYC_ADDRESS=\r\n# keep\r\nVITE_AMOY_BIKKURI_BANG_ADDRESS=old\r\n";
  expect(updateAddresses(env, mock, bang)).toBe(
    production +
      `VITE_AMOY_MOCK_JPYC_ADDRESS=${mock}\r\n# keep\r\nVITE_AMOY_BIKKURI_BANG_ADDRESS=${bang}\r\n`,
  );
  for (const invalid of ["", env + env])
    expect(() => updateAddresses(invalid, mock, bang)).toThrow();
});

test("Amoy のデプロイ取引と token() が一致した場合だけ採用する", async () => {
  expect(input).toBe("0x1234" + "0".repeat(24) + mock.slice(2));
  const tx = { from: account, input, value: 0n, to: null };
  const receipt = { status: "success", contractAddress: bang, transactionHash: zeroHash };
  const verify = (overrides = {}) =>
    verifyDeployment(
      {
        getChainId: async () => 80002,
        waitForTransactionReceipt: async () => receipt,
        getTransaction: async () => tx,
        getCode: async () => "0x1234",
        readContract: async () => mock,
        ...overrides,
      } as unknown as PublicClient,
      zeroHash,
      account,
      input,
      mock,
    );
  await expect(verify()).resolves.toBe(bang);
  for (const change of [
    { getChainId: async () => 137 },
    { waitForTransactionReceipt: async () => ({ ...receipt, status: "reverted" }) },
    { getTransaction: async () => ({ ...tx, from: mock }) },
    { getTransaction: async () => ({ ...tx, input: "0x" }) },
    { getCode: async () => undefined },
    { readContract: async () => bang },
  ])
    await expect(verify(change)).rejects.toThrow();
});
