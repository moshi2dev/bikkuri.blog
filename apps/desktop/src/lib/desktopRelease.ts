import * as v from "valibot";

const repository = "moshi2dev/bikkuri.blog";
export const releasesPage = `https://github.com/${repository}/releases`;
export const latestRelease = `${releasesPage}/latest`;
const releasesSchema = v.array(
  v.object({
    tag_name: v.string(),
    draft: v.boolean(),
    prerelease: v.boolean(),
    assets: v.array(v.object({ name: v.string(), state: v.string() })),
  }),
);

const installers = [
  {
    os: "mac",
    platform: "macOS（Apple Silicon）",
    asset: /^bikkuri\.blog_[\w.+-]+_aarch64\.dmg$/u,
  },
  { os: "windows", platform: "Windows（x64）", asset: /^bikkuri\.blog_[\w.+-]+_x64-setup\.exe$/u },
  {
    os: "linux",
    platform: "Arch Linux（x86_64）",
    asset: /^bikkuri-blog-[\w.+-]+-x86_64\.pkg\.tar\.zst$/u,
  },
  {
    os: "linux",
    platform: "Debian・Ubuntu（amd64）",
    asset: /^bikkuri\.blog_[\w.+-]+_amd64\.deb$/u,
  },
] as const;

export function desktopDownloads(input: unknown) {
  const releases = v
    .parse(releasesSchema, input)
    .filter(
      ({ tag_name, draft, prerelease }) =>
        /^desktop-v[\w.+-]+$/u.test(tag_name) && !draft && !prerelease,
    );
  return installers.flatMap(({ os, platform, asset }) => {
    for (const { tag_name, assets } of releases) {
      const installer = assets.find(({ name, state }) => state === "uploaded" && asset.test(name));
      if (installer)
        return [
          {
            os,
            platform,
            href: `${releasesPage}/download/${encodeURIComponent(tag_name)}/${encodeURIComponent(installer.name)}`,
          },
        ];
    }
    return [];
  });
}

export async function loadDesktopDownloads() {
  const response = await fetch(`https://api.github.com/repos/${repository}/releases?per_page=10`);
  if (!response.ok) throw new Error("DESKTOP_RELEASE_UNAVAILABLE");
  return desktopDownloads(await response.json());
}
