import { expect, it } from "vite-plus/test";
import { desktopDownloads, latestRelease } from "./desktopRelease";

it("selects the platform installers from the latest release assets", () => {
  const names = [
    "bikkuri.db",
    "bikkuri.blog_0.1.1_aarch64.dmg",
    "bikkuri.blog_0.1.1_x64-setup.exe",
    "bikkuri-blog-0.1.1-1-x86_64.pkg.tar.zst",
    "bikkuri.blog_0.1.1_amd64.deb",
  ];
  expect(
    desktopDownloads({ assets: names.map((name) => ({ name })) }).map(({ href }) => href),
  ).toEqual(names.slice(1).map((name) => `${latestRelease}/download/${name}`));
});

it("does not surface arbitrary release assets as installers", () => {
  expect(desktopDownloads({ assets: [{ name: "../bikkuri.blog_0.1.1_x64-setup.exe" }] })).toEqual(
    [],
  );
});
