<script setup lang="ts">
import AccountMenu from "../components/AccountMenu.vue";
import AppLayout from "../components/AppLayout.vue";
import ArticleSection from "../components/ArticleSection.vue";
</script>

<template>
  <AppLayout>
    <template #actions><AccountMenu :running="false" /></template>
    <ArticleSection />
  </AppLayout>
</template>
