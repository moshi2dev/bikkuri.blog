<script setup lang="ts">
import { Download } from "@lucide/vue";
import { useQuery } from "@tanstack/vue-query";
import AppLink from "./AppLink.vue";
import { latestRelease, loadDesktopDownloads, releasesPage } from "../lib/desktopRelease";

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
        <li v-for="{ platform, href } in downloads" :key="platform">
          <AppLink :href="href" severity="secondary">
            <Download :size="16" aria-hidden="true" />{{ platform }}
          </AppLink>
        </li>
      </ul>
      <AppLink v-if="isError || (!isPending && !downloads?.length)" :href="releasesPage" text>
        GitHub のリリース
      </AppLink>
    </section>
    <div class="commands">
      <h2>Homebrew</h2>
      <pre><code>brew install moshi2dev/tap/bikkuri-blog</code></pre>
      <h2>Scoop</h2>
      <pre><code>scoop bucket add bikkuri https://github.com/moshi2dev/scoop-bucket
scoop install bikkuri/bikkuri-blog</code></pre>
      <h2>pacman</h2>
      <p>未署名。設定先: <code>/etc/pacman.conf</code></p>
      <pre><code>[bikkuri]
SigLevel = Optional TrustAll
Server = {{ latestRelease }}/download</code></pre>
      <pre><code>sudo pacman -Sy bikkuri-blog</code></pre>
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
  gap: 0.3rem;
  font-size: 0.85rem;
}
.commands h2 {
  margin: 0.45rem 0 0;
  font-size: 0.95rem;
}
.commands p {
  margin: 0;
}
.downloads {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 0;
  list-style: none;
}
pre {
  margin: 0;
  padding: 0.45rem 0.65rem;
  border-radius: var(--p-border-radius-lg);
  background: var(--p-surface-100);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
