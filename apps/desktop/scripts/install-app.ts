import { randomUUID } from "node:crypto";
import { access, lstat, rename, rm } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

type InstallOperations = {
  copyBundle: (source: string, destination: string) => void | Promise<void>;
  renameBundle?: (source: string, destination: string) => Promise<void>;
  removeBundle?: (path: string) => Promise<void>;
};

export function resolveAppBundlePaths(scriptPath: string, applicationsDirectory: string) {
  const desktopDirectory = resolve(dirname(scriptPath), "..");
  return {
    source: join(desktopDirectory, "src-tauri/target/release/bundle/macos/bikkuri.blog.app"),
    destination: join(applicationsDirectory, "bikkuri.blog.app"),
  };
}

export async function installAppBundle(
  source: string,
  destination: string,
  operations: InstallOperations,
) {
  await access(source);

  const renameBundle = operations.renameBundle ?? rename;
  const removeBundle =
    operations.removeBundle ?? ((path) => rm(path, { recursive: true, force: true }));
  const id = randomUUID();
  const parent = dirname(destination);
  const appName = basename(destination);
  const staging = join(parent, `.${appName}-${id}.staging`);
  const backup = join(parent, `.${appName}-${id}.backup`);
  const hasPreviousInstall = await lstat(destination).then(
    () => true,
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return false;
      throw error;
    },
  );

  try {
    await operations.copyBundle(source, staging);
    if (hasPreviousInstall) await renameBundle(destination, backup);
    try {
      await renameBundle(staging, destination);
    } catch (error) {
      if (hasPreviousInstall) await renameBundle(backup, destination);
      throw error;
    }
  } finally {
    await removeBundle(staging);
  }

  if (hasPreviousInstall) await removeBundle(backup);
}
