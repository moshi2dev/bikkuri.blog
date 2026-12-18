<script setup lang="ts">
import AuthToast from "./components/AuthToast.vue";
import { provideBikkuriBang } from "./composables/useBikkuriBang";
import { useSignInCallback } from "./lib/signIn";
import { useExternalLinks } from "./lib/externalLinks";

useSignInCallback();
useExternalLinks();
provideBikkuriBang();
</script>

<template>
  <AuthToast />
  <RouterView v-slot="{ Component, route }">
    <component :is="Component" :key="route.path" />
  </RouterView>
</template>
