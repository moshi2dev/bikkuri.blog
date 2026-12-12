import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, test, vi } from "vite-plus/test";
import { installAppBundle, resolveAppBundlePaths } from "./install-app.ts";

async function createBundle(path: string, value: string) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, value);
}

test("resolves the app bundle relative to the installer script", () => {
  expect(
    resolveAppBundlePaths("/repo/apps/desktop/scripts/install-macos.ts", "/Applications"),
  ).toEqual({
    source: "/repo/apps/desktop/src-tauri/target/release/bundle/macos/bikkuri.blog.app",
    destination: "/Applications/bikkuri.blog.app",
  });
});

test("installs a new app bundle and replaces an existing bundle", async () => {
  const directory = await mkdtemp(join(tmpdir(), "bikkuri-install-test-"));
  const source = join(directory, "source.app");
  const destination = join(directory, "Applications", "bikkuri.blog.app");
  await createBundle(source, "new bundle");
  await createBundle(destination, "old bundle");

  try {
    await installAppBundle(source, destination, {
      copyBundle: (from, to) => cp(from, to),
    });
    await expect(readFile(destination, "utf8")).resolves.toBe("new bundle");

    await createBundle(source, "updated bundle");
    await installAppBundle(source, destination, {
      copyBundle: (from, to) => cp(from, to),
    });
    await expect(readFile(destination, "utf8")).resolves.toBe("updated bundle");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("restores the existing app bundle when replacement fails", async () => {
  const directory = await mkdtemp(join(tmpdir(), "bikkuri-install-test-"));
  const source = join(directory, "source.app");
  const destination = join(directory, "Applications", "bikkuri.blog.app");
  await createBundle(source, "new bundle");
  await createBundle(destination, "old bundle");
  let renameCalls = 0;
  const renameBundle = vi.fn(async (from: string, to: string) => {
    renameCalls += 1;
    if (renameCalls === 2) throw new Error("simulated install failure");
    await rename(from, to);
  });

  try {
    await expect(
      installAppBundle(source, destination, {
        copyBundle: (from, to) => cp(from, to),
        renameBundle,
      }),
    ).rejects.toThrow("simulated install failure");

    await expect(readFile(destination, "utf8")).resolves.toBe("old bundle");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("leaves the installed app bundle unchanged when the source is missing", async () => {
  const directory = await mkdtemp(join(tmpdir(), "bikkuri-install-test-"));
  const destination = join(directory, "Applications", "bikkuri.blog.app");
  await createBundle(destination, "old bundle");

  try {
    await expect(
      installAppBundle(join(directory, "missing.app"), destination, {
        copyBundle: (from, to) => cp(from, to),
      }),
    ).rejects.toThrow();

    await expect(readFile(destination, "utf8")).resolves.toBe("old bundle");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
