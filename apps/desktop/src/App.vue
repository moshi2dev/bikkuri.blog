<script setup lang="ts">
import { useSignInCallback } from "./lib/signIn";

useSignInCallback();
</script>

<template>
  <RouterView v-slot="{ Component, route }">
    <component :is="Component" :key="route.path" />
  </RouterView>
</template>
