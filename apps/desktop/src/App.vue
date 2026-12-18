<script setup lang="ts">
import AuthToast from "./components/AuthToast.vue";
import OsuPlayer from "./components/OsuPlayer.vue";
import Toast from "primevue/toast";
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
  <OsuPlayer />
  <Toast
    position="top-right"
    :breakpoints="{ '480px': { width: 'calc(100% - 2rem)', right: '1rem' } }"
  />
  <RouterView v-slot="{ Component, route }">
    <component :is="Component" :key="route.name === 'article' ? route.fullPath : route.path" />
  </RouterView>
</template>
