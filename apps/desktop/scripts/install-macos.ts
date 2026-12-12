import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { access, lstat, rename, rm } from "node:fs/promises";
import { constants } from "node:fs";
import { join, resolve } from "node:path";

if (process.platform !== "darwin") {
  throw new Error("This task requires macOS.");
}

const applicationsDirectory = "/Applications";
const source = resolve("src-tauri/target/release/bundle/macos/bikkuri.blog.app");
const destination = join(applicationsDirectory, "bikkuri.blog.app");
const temporarySuffix = randomUUID();
const staging = join(applicationsDirectory, `.bikkuri.blog-${temporarySuffix}.app`);
const backup = join(applicationsDirectory, `.bikkuri.blog-${temporarySuffix}.backup.app`);

try {
  await access(source);
} catch {
  throw new Error("Build the app bundle before installing it.");
}
try {
  await access(applicationsDirectory, constants.W_OK);
} catch {
  throw new Error("Cannot write to /Applications. Copy the app bundle there manually.");
}

const hasPreviousInstall = await lstat(destination).then(
  () => true,
  (error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return false;
    throw error;
  },
);

// deep link を macOS に認識させるため、ビルドした app bundle を /Applications に配置する。
try {
  execFileSync("ditto", ["--rsrc", "--extattr", "--acl", source, staging], {
    stdio: "inherit",
  });
  if (hasPreviousInstall) await rename(destination, backup);
  try {
    await rename(staging, destination);
  } catch (error) {
    if (hasPreviousInstall) await rename(backup, destination);
    throw error;
  }
} finally {
  await rm(staging, { recursive: true, force: true });
}

await rm(backup, { recursive: true, force: true });
console.info(`Installed bikkuri.blog to ${destination}.`);
console.info("Open the app and verify that sign-in returns to it.");
