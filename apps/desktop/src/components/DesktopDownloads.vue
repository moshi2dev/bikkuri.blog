<script setup lang="ts">
import { PhAppleLogo, PhDownloadSimple, PhLinuxLogo, PhWindowsLogo } from "@phosphor-icons/vue";
import { useQuery } from "@tanstack/vue-query";
import AppLink from "./AppLink.vue";
import InstallCommand from "./InstallCommand.vue";
import { latestRelease, loadDesktopDownloads, releasesPage } from "../lib/desktopRelease";

const icons = { mac: PhAppleLogo, windows: PhWindowsLogo, linux: PhLinuxLogo };
const scoop =
  "scoop bucket add bikkuri https://github.com/moshi2dev/scoop-bucket\nscoop install bikkuri/bikkuri-blog";
const pacmanConfig = `[bikkuri]\nSigLevel = Optional TrustAll\nServer = ${latestRelease}/download`;

const {
  data: downloads,
  isPending,
  isError,
} = useQuery({
  queryKey: ["desktop-downloads"],
  queryFn: loadDesktopDownloads,
  staleTime: 5 * 60_000,
  retry: false,
});
</script>

<template>
  <section class="desktop-downloads" aria-label="アプリのインストール">
    <section aria-label="最新版のダウンロード">
      <p v-if="isPending" role="status">インストーラーを取得中…</p>
      <p v-else-if="isError || !downloads?.length" role="status">
        インストーラーを取得できませんでした。
      </p>
      <ul v-else class="downloads">
        <li v-for="{ os, platform, href } in downloads" :key="platform">
          <AppLink
            :href="href"
            severity="secondary"
            class="download"
            :aria-label="`${platform}をダウンロード`"
          >
            <component
              :is="icons[os]"
              :size="22"
              weight="fill"
              class="platform-icon"
              aria-hidden="true"
            />
            <span>{{ platform }}</span>
            <PhDownloadSimple class="download-icon" :size="16" aria-hidden="true" />
          </AppLink>
        </li>
      </ul>
      <AppLink v-if="isError || (!isPending && !downloads?.length)" :href="releasesPage" text>
        GitHub のリリース
      </AppLink>
    </section>
    <div class="commands">
      <InstallCommand label="Homebrew" command="brew install moshi2dev/tap/bikkuri-blog" />
      <InstallCommand label="Scoop" :command="scoop" />
      <InstallCommand label="/etc/pacman.conf（未署名）" :command="pacmanConfig" />
      <InstallCommand label="pacman" command="sudo pacman -Sy bikkuri-blog" />
    </div>
  </section>
</template>

<style scoped>
.desktop-downloads {
  margin-block-start: 1rem;
  min-width: 0;
}
.commands {
  display: grid;
  gap: 0.5rem;
}
.downloads {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
  gap: 0.5rem;
  margin: 0 0 0.8rem;
  padding: 0;
  list-style: none;
}
.download {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  height: 100%;
  min-height: 3rem;
  padding: 0.5rem 0.65rem;
  border: 1px solid var(--p-primary-200);
  border-radius: 0.75rem;
  background: var(--p-surface-0);
  color: var(--p-text-color);
  text-align: start;
  font-size: 0.8rem;
}
.download:hover {
  border-color: var(--p-primary-400);
  background: var(--p-highlight-background);
  color: var(--p-text-color);
}
.platform-icon,
.download-icon {
  color: var(--p-primary-600);
}
</style>
