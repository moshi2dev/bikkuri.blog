import { execFileSync } from "node:child_process";
import { access } from "node:fs/promises";
import { constants } from "node:fs";
import { join, resolve } from "node:path";
import { installAppBundle } from "./install-app.ts";

if (process.platform !== "darwin") {
  throw new Error("This task requires macOS.");
}

const applicationsDirectory = "/Applications";
const source = resolve("src-tauri/target/release/bundle/macos/bikkuri.blog.app");
const destination = join(applicationsDirectory, "bikkuri.blog.app");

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

// macOS に deep link を登録するため、ビルドした app bundle を /Applications に配置
await installAppBundle(source, destination, {
  copyBundle: (bundleSource, bundleDestination) => {
    execFileSync("ditto", ["--rsrc", "--extattr", "--acl", bundleSource, bundleDestination], {
      stdio: "inherit",
    });
  },
});
console.info(`Installed bikkuri.blog to ${destination}.`);
console.info("Open the app and verify that sign-in returns to it.");
