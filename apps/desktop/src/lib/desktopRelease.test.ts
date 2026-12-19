import { expect, it } from "vite-plus/test";
import { desktopDownloads, releasesPage } from "./desktopRelease";

const release = (version: string, names: string[]) => ({
  tag_name: `desktop-v${version}`,
  draft: false,
  prerelease: false,
  assets: names.map((name) => ({ name, state: "uploaded" })),
});

it("selects the platform installers from the latest release assets", () => {
  const names = [
    "bikkuri.db",
    "bikkuri.blog_0.1.1_aarch64.dmg",
    "bikkuri.blog_0.1.1_x64-setup.exe",
    "bikkuri-blog-0.1.1-1-x86_64.pkg.tar.zst",
    "bikkuri.blog_0.1.1_amd64.deb",
  ];
  expect(desktopDownloads([release("0.1.1", names)]).map(({ href }) => href)).toEqual(
    names.slice(1).map((name) => `${releasesPage}/download/desktop-v0.1.1/${name}`),
  );
});

it("keeps each platform downloadable while newer releases are uploading", () => {
  const mac = "bikkuri.blog_0.1.2_aarch64.dmg";
  const windows = "bikkuri.blog_0.1.1_x64-setup.exe";
  const releases = [release("0.1.3", []), release("0.1.2", [mac]), release("0.1.1", [windows])];
  expect(desktopDownloads(releases).map(({ href }) => href)).toEqual([
    `${releasesPage}/download/desktop-v0.1.2/${mac}`,
    `${releasesPage}/download/desktop-v0.1.1/${windows}`,
  ]);
});

it("does not surface arbitrary release assets as installers", () => {
  expect(desktopDownloads([release("0.1.1", ["../bikkuri.blog_0.1.1_x64-setup.exe"])])).toEqual([]);
});
