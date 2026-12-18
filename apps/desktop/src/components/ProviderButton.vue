<script setup lang="ts">
import { ArrowRight } from "@lucide/vue";
import Button from "primevue/button";

defineProps<{ name: string; logo: string }>();
</script>

<template>
  <Button fluid severity="secondary" outlined rounded lang="en">
    <img width="18" height="18" :src="logo" alt="" />
    Sign in with {{ name }}
    <ArrowRight :size="18" />
  </Button>
</template>
