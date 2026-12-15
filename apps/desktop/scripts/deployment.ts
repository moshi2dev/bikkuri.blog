import { execFileSync } from "node:child_process";
import {
  encodeDeployData,
  isAddress,
  isAddressEqual,
  isHex,
  zeroAddress,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";
import { polygon, polygonAmoy } from "viem/chains";
import { bikkuriBangAbi } from "../src/lib/bikkuriBangAbi.ts";

export const desktop = new URL("../", import.meta.url);

export function deploymentChain(args: string[]) {
  if (args.length === 1) {
    if (args[0] === "amoy") return polygonAmoy;
    if (args[0] === "polygon") return polygon;
  }
  throw new Error("使い方: vp run desktop#deploy <amoy|polygon>");
}

type DeploymentChain = ReturnType<typeof deploymentChain>;

export async function productionToken(env: string, client: Pick<PublicClient, "getCode">) {
  const entries = [...env.matchAll(/^VITE_JPYC_CONTRACT_ADDRESS=([^\r\n]*)/gm)];
  const address = entries[0]?.[1].trim();
  if (entries.length !== 1 || !address || !isAddress(address) || address === zeroAddress)
    throw new Error(".env の VITE_JPYC_CONTRACT_ADDRESS を確認してください。");
  const code = await client.getCode({ address });
  if (!code || code === "0x")
    throw new Error("Polygon 本番で指定先のコントラクトが見つかりません。");
  return address;
}

export function compileContracts(chain: DeploymentChain) {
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
      chain.id === polygon.id
        ? "forge build --root . --silent contracts/BikkuriBang.sol && cat out/BikkuriBang.sol/BikkuriBang.json"
        : [
            "forge build --root . --silent dev/MockJPYC.sol contracts/BikkuriBang.sol",
            "cat out/BikkuriBang.sol/BikkuriBang.json",
            "echo",
            "cat out/MockJPYC.sol/MockJPYC.json",
          ].join("\n"),
    ],
    { cwd: desktop, encoding: "utf8" },
  );
  const [bang, mock] = output
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line): Hex => {
      const code: unknown = JSON.parse(line).bytecode.object;
      if (!isHex(code) || code.length <= 2) throw new Error("コンパイル結果が不正です。");
      return code;
    });
  if (!bang || (chain.id === polygonAmoy.id && !mock))
    throw new Error("コンパイル結果が不足しています。");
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
  chain: DeploymentChain,
  hash: Hex,
  sender: Address,
  data: Hex,
  token?: Address,
) {
  if ((await client.getChainId()) !== chain.id)
    throw new Error(`${chain.name} の RPC を確認してください。`);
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
    if (!isAddressEqual(configured, token))
      throw new Error("token() が指定した JPYC と一致しません。");
  }
  return address;
}

export function updateAddresses(
  env: string,
  chain: DeploymentChain,
  token: Address,
  bang: Address,
) {
  const entries =
    chain.id === polygon.id
      ? { VITE_BIKKURI_BANG_ADDRESS: bang }
      : { VITE_AMOY_MOCK_JPYC_ADDRESS: token, VITE_AMOY_BIKKURI_BANG_ADDRESS: bang };
  for (const [key, value] of Object.entries(entries)) {
    const pattern = new RegExp(`^${key}=[^\\r\\n]*`, "gm");
    if (env.match(pattern)?.length !== 1) throw new Error(`.env の ${key} を確認してください。`);
    env = env.replace(pattern, `${key}=${value}`);
  }
  return env;
}
