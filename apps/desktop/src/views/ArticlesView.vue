<script setup lang="ts">
import { Pencil } from "@lucide/vue";
import AppLink from "../components/AppLink.vue";
import AccountMenu from "../components/AccountMenu.vue";
import AppLayout from "../components/AppLayout.vue";
import ArticleSection from "../components/ArticleSection.vue";
import { runningPrompt } from "../lib/session";
</script>

<template>
  <AppLayout>
    <template #actions>
      <AppLink :to="{ name: 'write-article' }"><Pencil :size="16" />記事を書く</AppLink>
      <AccountMenu :running="runningPrompt" />
    </template>
    <ArticleSection />
  </AppLayout>
</template>
