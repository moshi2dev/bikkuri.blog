import { execFileSync } from "node:child_process";
import { access } from "node:fs/promises";
import { constants } from "node:fs";
import { fileURLToPath } from "node:url";
import { installAppBundle, resolveAppBundlePaths } from "./install-app.ts";

if (process.platform !== "darwin") {
  throw new Error("This task requires macOS.");
}

const applicationsDirectory = "/Applications";
const { source, destination } = resolveAppBundlePaths(
  fileURLToPath(import.meta.url),
  applicationsDirectory,
);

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

// macOS に deep link を登録するため、ビルドした app bundle を /Applications に配置する。
await installAppBundle(source, destination, {
  copyBundle: (bundleSource, bundleDestination) => {
    execFileSync("ditto", ["--rsrc", "--extattr", "--acl", bundleSource, bundleDestination], {
      stdio: "inherit",
    });
  },
});
await access(destination);
console.info(`Installed bikkuri.blog to ${destination}.`);
console.info("Open the app and verify that sign-in returns to it.");
