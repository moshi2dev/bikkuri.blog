<script setup lang="ts">
import { ArrowLeft } from "@lucide/vue";
import AppLink from "../components/AppLink.vue";
import AppLayout from "../components/AppLayout.vue";
import ArticleForm from "../components/ArticleForm.vue";
</script>

<template>
  <AppLayout title="記事を書く">
    <template #actions>
      <AppLink :to="{ name: 'articles' }" severity="secondary">
        <ArrowLeft :size="16" />記事一覧
      </AppLink>
    </template>
    <ArticleForm />
  </AppLayout>
</template>
