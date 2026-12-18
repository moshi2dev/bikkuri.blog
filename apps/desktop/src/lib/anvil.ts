import { createWalletClient, http } from "viem";
import { getCode } from "viem/actions";
import { anvil } from "viem/chains";

// 新しい Anvil の先頭口座が最初にデプロイする MockJPYC と 2 番目の口座。
export const mockJpyc = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
export const testBang = "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512";
export const testRecipient = "0x70997970c51812dc3a010c7d01b50e0d17dc79c8";

export async function connectAnvil() {
  const client = createWalletClient({ chain: anvil, transport: http() });
  const chainId = await client.getChainId().catch((cause) => {
    throw new Error(
      `Anvil（${anvil.rpcUrls.default.http[0]}）に接続できません。リポジトリのルートで vp run desktop#anvil:up（Podman の場合は CONTAINER_ENGINE=podman vp run desktop#anvil:up） を実行し、準備完了後に再接続してください。`,
      { cause },
    );
  });
  if (chainId !== anvil.id) throw new Error("Anvil のチェーン ID は 31337 にしてください。");
  const code = await getCode(client, { address: mockJpyc });
  if (!code || !(await getCode(client, { address: testBang })))
    throw new Error("模擬 JPYC とびっくりバンのデプロイ完了後に再接続してください。");
  if (!(await client.getAddresses()).length) throw new Error("Anvil のテスト口座がありません。");
  return client;
}
