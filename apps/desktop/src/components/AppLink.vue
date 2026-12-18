<script setup lang="ts">
import Button from "primevue/button";
import type { RouteLocationRaw } from "vue-router";

defineOptions({ inheritAttrs: false });
defineProps<
  | { to: RouteLocationRaw; href?: never; target?: never; rel?: never }
  | { href: string; to?: never; target?: string; rel?: string }
>();
</script>

<template>
  <Button
    :as="to ? 'router-link' : 'a'"
    v-bind="{ ...$attrs, ...(to ? { to } : { href, target, rel }) }"
    rounded
    class="app-link"
  >
    <slot />
  </Button>
</template>

<style scoped>
.app-link {
  text-decoration: none;
}
</style>
