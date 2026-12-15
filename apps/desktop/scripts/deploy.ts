import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createPublicClient, http, isAddress, isHash, type Address } from "viem";
import { polygon } from "viem/chains";
import {
  bangDeployment,
  compileContracts,
  desktop,
  deploymentChain,
  productionToken,
  updateAddresses,
  verifyDeployment,
} from "./deployment.ts";

const chain = deploymentChain(process.argv.slice(2));
const production = chain.id === polygon.id;
const env = new URL(".env", desktop);
const original = readFileSync(env, "utf8");
const client = createPublicClient({ chain, transport: http() });
if ((await client.getChainId()) !== chain.id) throw new Error(`${chain.name} に接続できません。`);
const jpyc = production ? await productionToken(original, client) : undefined;
console.log(`${chain.name} 用のコントラクトをコンパイルしています。`);
const codes = compileContracts(chain);
const page = readFileSync(new URL("deploy.html", import.meta.url), "utf8").replace(
  '"__CONFIG__"',
  JSON.stringify({
    chainId: chain.id,
    network: chain.name,
    jpyc,
    data: jpyc ? bangDeployment(codes.bang, jpyc) : codes.mock,
  }),
);
const path = "/" + randomUUID();
let origin: string;
let first: { account: Address; token: Address } | undefined;
let busy = false;
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  if ("http://" + req.headers.host !== origin || req.url !== path || busy)
    return res.writeHead(404).end();
  if (req.method === "GET")
    return res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(page);
  if (
    req.method !== "POST" ||
    req.headers.origin !== origin ||
    req.headers["content-type"] !== "application/json"
  )
    return res.writeHead(403).end();
  busy = true;
  try {
    let body = "";
    for await (const part of req) {
      body += part;
      if (body.length > 512) throw new Error("リクエストが不正です。");
    }
    const { account, hash, step } = JSON.parse(body);
    if (step === "abort") throw new Error("処理を中止しました。");
    if (
      !isAddress(account) ||
      !isHash(hash) ||
      step !== (first ? 2 : 1) ||
      (first && first.account !== account)
    )
      throw new Error("口座または取引を確認してください。");
    console.log(`取引 ${step}: ${chain.blockExplorers.default.url}/tx/${hash}`);
    const token = jpyc ?? first?.token;
    const data = token ? bangDeployment(codes.bang, token) : codes.mock;
    const address = await verifyDeployment(client, chain, hash, account, data, token);
    if (!token) {
      first = { account, token: address };
      console.log("VITE_AMOY_MOCK_JPYC_ADDRESS=" + address);
      res.end(JSON.stringify({ address, data: bangDeployment(codes.bang, address) }));
      busy = false;
      return;
    }
    console.log(
      (production ? "VITE_BIKKURI_BANG_ADDRESS=" : "VITE_AMOY_BIKKURI_BANG_ADDRESS=") + address,
    );
    const next = updateAddresses(original, chain, token, address);
    if (readFileSync(env, "utf8") !== original) throw new Error("実行中に .env が変更されました。");
    const temp = new URL(".env." + randomUUID(), desktop);
    writeFileSync(temp, next, { flag: "wx" });
    renameSync(temp, env);
    res.end(JSON.stringify({ address }));
    console.log("apps/desktop/.env を更新しました。");
  } catch (error) {
    const message = error instanceof Error ? error.message : "デプロイを確認できませんでした。";
    console.error(message);
    process.exitCode = 1;
    res.writeHead(400).end(message);
  }
  server.close();
});

server.listen(0, "127.0.0.1", () => {
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("起動に失敗しました。");
  origin = "http://127.0.0.1:" + addr.port;
  const url = origin + path;
  console.log("ウォレット拡張機能のあるブラウザで開いてください。\n" + url);
  const [command, ...args] =
    process.platform === "win32"
      ? ["rundll32.exe", "url.dll,FileProtocolHandler", url]
      : [process.platform === "darwin" ? "open" : "xdg-open", url];
  const child = spawn(command, args, { stdio: "ignore", detached: true, windowsHide: true });
  child.on("error", () => console.warn("上記 URL を手動で開いてください。"));
  child.unref();
});
