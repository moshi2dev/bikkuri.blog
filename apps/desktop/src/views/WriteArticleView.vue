<script setup lang="ts">
import Button from "primevue/button";
import AppLayout from "../components/AppLayout.vue";
import ArticleForm from "../components/ArticleForm.vue";
</script>

<template>
  <AppLayout title="記事を書く">
    <template #actions>
      <Button as="router-link" :to="{ name: 'articles' }" severity="secondary" label="記事一覧" />
    </template>
    <ArticleForm />
  </AppLayout>
</template>
