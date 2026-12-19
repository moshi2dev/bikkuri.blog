<script setup lang="ts">
import { Download } from "@lucide/vue";
import { useQuery } from "@tanstack/vue-query";
import AppLayout from "../components/AppLayout.vue";
import AppLink from "../components/AppLink.vue";
import { latestRelease, loadDesktopDownloads } from "../lib/desktopRelease";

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
  <AppLayout title="bikkuri.blog をインストール">
    <template #actions>
      <AppLink :to="{ name: 'articles' }" text>Web 版を開く</AppLink>
    </template>
    <section aria-labelledby="download-heading">
      <h2 id="download-heading">最新版のダウンロード</h2>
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
      <AppLink :href="latestRelease" text>GitHub のリリースを見る</AppLink>
    </section>
    <section aria-labelledby="packages-heading">
      <h2 id="packages-heading">パッケージマネージャーでインストール</h2>
      <h3>macOS（Apple Silicon）</h3>
      <pre><code>brew install moshi2dev/tap/bikkuri-blog</code></pre>
      <p>アプリは署名されていません。</p>
      <h3>Windows</h3>
      <pre><code>scoop bucket add bikkuri https://github.com/moshi2dev/scoop-bucket
scoop install bikkuri/bikkuri-blog</code></pre>
      <h3>Arch Linux</h3>
      <p>パッケージは署名されていません。<code>/etc/pacman.conf</code> に次を追加します。</p>
      <pre><code>[bikkuri]
SigLevel = Optional TrustAll
Server = {{ latestRelease }}/download</code></pre>
      <pre><code>sudo pacman -Sy bikkuri-blog</code></pre>
    </section>
  </AppLayout>
</template>

<style scoped>
section + section {
  margin-block-start: 2rem;
}
.downloads {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding: 0;
  list-style: none;
}
pre {
  padding: 0.75rem;
  border-radius: var(--p-border-radius-lg);
  background: var(--p-surface-100);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
