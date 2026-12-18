<script setup lang="ts">
import { provideBikkuriBang } from "./composables/useBikkuriBang";
import { useSignInCallback } from "./lib/signIn";

useSignInCallback();
provideBikkuriBang();
</script>

<template>
  <RouterView v-slot="{ Component, route }">
    <component :is="Component" :key="route.path" />
  </RouterView>
</template>
