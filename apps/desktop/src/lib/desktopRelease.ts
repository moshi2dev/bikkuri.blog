import * as v from "valibot";

const repository = "moshi2dev/bikkuri.blog";
export const latestRelease = `https://github.com/${repository}/releases/latest`;
const releaseSchema = v.object({ assets: v.array(v.object({ name: v.string() })) });

const installers = [
  { platform: "macOS（Apple Silicon）", asset: /^bikkuri\.blog_[\w.+-]+_aarch64\.dmg$/u },
  { platform: "Windows（x64）", asset: /^bikkuri\.blog_[\w.+-]+_x64-setup\.exe$/u },
  { platform: "Arch Linux（x86_64）", asset: /^bikkuri-blog-[\w.+-]+-x86_64\.pkg\.tar\.zst$/u },
  { platform: "Debian・Ubuntu（amd64）", asset: /^bikkuri\.blog_[\w.+-]+_amd64\.deb$/u },
];

export function desktopDownloads(release: unknown) {
  const { assets } = v.parse(releaseSchema, release);
  return installers.flatMap(({ platform, asset }) => {
    const installer = assets.find(({ name }) => asset.test(name));
    return installer
      ? [{ platform, href: `${latestRelease}/download/${encodeURIComponent(installer.name)}` }]
      : [];
  });
}

export async function loadDesktopDownloads() {
  const response = await fetch(`https://api.github.com/repos/${repository}/releases/latest`);
  if (!response.ok) throw new Error("DESKTOP_RELEASE_UNAVAILABLE");
  return desktopDownloads(await response.json());
}
