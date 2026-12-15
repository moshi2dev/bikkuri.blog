import { execFileSync } from "node:child_process";
import {
  encodeDeployData,
  isAddressEqual,
  isHex,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";
import { polygonAmoy } from "viem/chains";
import { bikkuriBangAbi } from "../src/lib/bikkuriBangAbi.ts";

export const desktop = new URL("../", import.meta.url);

export function compileContracts() {
  const engine = process.env.CONTAINER_ENGINE ?? "docker";
  if (engine !== "docker" && engine !== "podman") throw new Error("Invalid CONTAINER_ENGINE");
  const output = execFileSync(
    engine,
    [
      "compose",
      "run",
      "--rm",
      "-T",
      "--entrypoint",
      "sh",
      "anvil",
      "-ec",
      [
        "forge build --root . --silent dev/MockJPYC.sol contracts/BikkuriBang.sol",
        "cat out/MockJPYC.sol/MockJPYC.json",
        "echo",
        "cat out/BikkuriBang.sol/BikkuriBang.json",
      ].join("\n"),
    ],
    { cwd: desktop, encoding: "utf8" },
  );
  const [mock, bang] = output
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line): Hex => {
      const code: unknown = JSON.parse(line).bytecode.object;
      if (!isHex(code) || code.length <= 2) throw new Error("コンパイル結果が不正です。");
      return code;
    });
  if (!mock || !bang) throw new Error("2 件のコンパイル結果が必要です。");
  return { mock, bang };
}

export function bangDeployment(bytecode: Hex, token: Address) {
  return encodeDeployData({
    abi: [
      {
        type: "constructor",
        inputs: [{ type: "address", name: "jpyc" }],
        stateMutability: "nonpayable",
      },
    ],
    bytecode,
    args: [token],
  });
}

export async function verifyDeployment(
  client: PublicClient,
  hash: Hex,
  sender: Address,
  data: Hex,
  token?: Address,
) {
  if ((await client.getChainId()) !== polygonAmoy.id)
    throw new Error("Amoy の RPC を確認してください。");
  const receipt = await client.waitForTransactionReceipt({ hash, timeout: 180_000 });
  const address = receipt.contractAddress;
  if (receipt.transactionHash !== hash || receipt.status !== "success" || !address)
    throw new Error("デプロイの成功を確認できませんでした。");
  const tx = await client.getTransaction({ hash });
  if (
    tx.to ||
    !isAddressEqual(tx.from, sender) ||
    tx.input !== data ||
    tx.value !== 0n ||
    !(await client.getCode({ address }))
  )
    throw new Error("送信元またはデプロイ内容が一致しません。");
  if (token) {
    const configured = await client.readContract({
      address,
      abi: bikkuriBangAbi,
      functionName: "token",
    });
    if (!isAddressEqual(configured, token)) throw new Error("token() が模擬 JPYC と一致しません。");
  }
  return address;
}

export function updateAddresses(env: string, mock: Address, bang: Address) {
  const entries = { VITE_AMOY_MOCK_JPYC_ADDRESS: mock, VITE_AMOY_BIKKURI_BANG_ADDRESS: bang };
  for (const [key, value] of Object.entries(entries)) {
    const pattern = new RegExp(`^${key}=[^\\r\\n]*`, "gm");
    if (env.match(pattern)?.length !== 1) throw new Error(`.env の ${key} を確認してください。`);
    env = env.replace(pattern, `${key}=${value}`);
  }
  return env;
}
