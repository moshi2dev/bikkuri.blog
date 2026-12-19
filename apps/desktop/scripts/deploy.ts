import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createPublicClient, http, isAddress, isHash } from "viem";
import {
  bangDeployment,
  bangKey,
  bangBlockKey,
  compileBang,
  desktop,
  deploymentChain,
  deploymentToken,
  updateBangDeployment,
  verifyDeployment,
} from "./deployment.ts";

const chain = deploymentChain(process.argv.slice(2));
const env = new URL(".env", desktop);
const original = readFileSync(env, "utf8");
const client = createPublicClient({ chain, transport: http() });
if ((await client.getChainId()) !== chain.id) throw new Error(`${chain.name} に接続できません。`);
const jpyc = await deploymentToken(original, chain, client);
console.log(`${chain.name} 用のコントラクトをコンパイルしています。`);
const data = bangDeployment(compileBang(), jpyc);
const page = readFileSync(new URL("deploy.html", import.meta.url), "utf8").replace(
  '"__CONFIG__"',
  JSON.stringify({
    chainId: chain.id,
    network: chain.name,
    jpyc,
    data,
    key: [bangKey(chain), bangBlockKey(chain)].join(" と "),
  }),
);
const path = "/" + randomUUID();
let origin: string;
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
    const { account, hash, abort } = JSON.parse(body);
    if (abort) throw new Error("処理を中止しました。");
    if (!isAddress(account) || !isHash(hash)) throw new Error("口座または取引を確認してください。");
    console.log(`取引: ${chain.blockExplorers.default.url}/tx/${hash}`);
    const { address, blockNumber } = await verifyDeployment(
      client,
      chain,
      hash,
      account,
      data,
      jpyc,
    );
    console.log(`${bangKey(chain)}=${address}`);
    console.log(`${bangBlockKey(chain)}=${blockNumber}`);
    const next = updateBangDeployment(original, chain, address, blockNumber);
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
