import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const target = execFileSync("rustc", ["--print", "host-tuple"], { encoding: "utf8" }).trim();
const targetConfig = {
  "aarch64-apple-darwin": ["node24-macos-arm64", "keyring-darwin-arm64"],
  "x86_64-apple-darwin": ["node24-macos-x64", "keyring-darwin-x64"],
  "aarch64-pc-windows-msvc": ["node24-win-arm64", "keyring-win32-arm64-msvc"],
  "x86_64-pc-windows-msvc": ["node24-win-x64", "keyring-win32-x64-msvc"],
  "aarch64-unknown-linux-gnu": ["node24-linux-arm64", "keyring-linux-arm64-gnu"],
  "x86_64-unknown-linux-gnu": ["node24-linux-x64", "keyring-linux-x64-gnu"],
}[target];

if (!targetConfig) throw new Error(`Unsupported desktop build target: ${target}`);
const [pkgTarget, keyringTarget] = targetConfig;

const binaryDirectory = join("src-tauri", "binaries");
const binaryName = `bikkuri-api-${target}${target.includes("windows") ? ".exe" : ""}`;
await mkdir(binaryDirectory, { recursive: true });

execFileSync(
  "vp",
  [
    "pack",
    "sidecar.ts",
    "--format",
    "cjs",
    "--platform",
    "node",
    "--out-dir",
    ".sidecar-build",
    "--from-vite",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      PKG_CACHE_PATH: join(process.cwd(), "node_modules", ".cache", "pkg"),
    },
  },
);
const bundledSidecar = join(".sidecar-build", "sidecar.cjs");
const bundledSource = await readFile(bundledSidecar, "utf8");
await writeFile(bundledSidecar, `require("@napi-rs/${keyringTarget}");\n${bundledSource}`);
execFileSync(
  "vp",
  [
    "exec",
    "pkg",
    ".sidecar-build/sidecar.cjs",
    "--targets",
    pkgTarget,
    "--output",
    join(binaryDirectory, binaryName),
    "--compress",
    "GZip",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      PKG_CACHE_PATH: join(process.cwd(), "node_modules", ".cache", "pkg"),
    },
  },
);
