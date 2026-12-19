<script setup lang="ts">
import { Download, Pencil } from "@lucide/vue";
import { isWeb } from "../lib/platform";
import AppLink from "../components/AppLink.vue";
import AccountMenu from "../components/AccountMenu.vue";
import AppLayout from "../components/AppLayout.vue";
import ArticleSection from "../components/ArticleSection.vue";
</script>

<template>
  <AppLayout>
    <template #actions>
      <AppLink v-if="isWeb" :to="{ name: 'download' }" severity="secondary">
        <Download :size="16" aria-hidden="true" />インストール
      </AppLink>
      <AppLink :to="{ name: 'write-article' }"><Pencil :size="16" />記事を書く</AppLink>
      <AccountMenu />
    </template>
    <ArticleSection />
  </AppLayout>
</template>
