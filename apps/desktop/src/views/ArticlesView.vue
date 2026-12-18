<script setup lang="ts">
import Button from "primevue/button";
import AccountMenu from "../components/AccountMenu.vue";
import AppLayout from "../components/AppLayout.vue";
import ArticleSection from "../components/ArticleSection.vue";
</script>

<template>
  <AppLayout>
    <template #actions>
      <Button as="router-link" :to="{ name: 'write-article' }" label="記事を書く" />
      <AccountMenu :running="false" />
    </template>
    <ArticleSection />
  </AppLayout>
</template>
