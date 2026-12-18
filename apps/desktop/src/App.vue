<script setup lang="ts">
import Toast from "primevue/toast";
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
  <Toast
    group="bikkuri-bang"
    position="bottom-center"
    :breakpoints="{ '480px': { width: 'calc(100% - 2rem)' } }"
  />
  <RouterView v-slot="{ Component, route }">
    <component :is="Component" :key="route.path" />
  </RouterView>
</template>
