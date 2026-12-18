<script setup lang="ts">
import Toast from "primevue/toast";
import AuthToast from "./components/AuthToast.vue";
import { provideBikkuriBang } from "./composables/useBikkuriBang";
import { useArticleLinks } from "./lib/useArticleLinks";
import { useSignInCallback } from "./lib/signIn";
import { useExternalLinks } from "./lib/externalLinks";

useSignInCallback();
useArticleLinks();
useExternalLinks();
provideBikkuriBang();
</script>

<template>
  <AuthToast />
  <Toast
    position="top-right"
    :breakpoints="{ '480px': { width: 'calc(100% - 2rem)', right: '1rem' } }"
  />
  <Toast
    group="bikkuri-bang"
    position="bottom-center"
    :breakpoints="{ '480px': { width: 'calc(100% - 2rem)' } }"
  />
  <RouterView v-slot="{ Component, route }">
    <component :is="Component" :key="route.name === 'article' ? route.fullPath : route.path" />
  </RouterView>
</template>

<style>
html {
  scrollbar-color: var(--p-surface-600) transparent;
}

* {
  scrollbar-width: thin;
}

@media (forced-colors: active) {
  * {
    scrollbar-width: auto;
  }
}
</style>
