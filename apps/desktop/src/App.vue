<script setup lang="ts">
import { provideBikkuriBang } from "./composables/useBikkuriBang";
import { session } from "./lib/session";
import { useSignInCallback } from "./lib/signIn";

useSignInCallback();
provideBikkuriBang();
</script>

<template>
  <RouterView v-slot="{ Component, route }">
    <KeepAlive :include="session.connected ? 'ChatView' : []">
      <component :is="Component" :key="route.path" />
    </KeepAlive>
  </RouterView>
</template>
