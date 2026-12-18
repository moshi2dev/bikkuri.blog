<script setup lang="ts">
import Card from "primevue/card";

defineProps<{ title: string }>();
</script>

<template>
  <Card class="auth-card">
    <template #title><h1 class="auth-title">{{ title }}</h1></template>
    <template #content><slot /></template>
  </Card>
</template>

<style scoped>
.auth-card {
  width: min(100%, 26rem);
  margin-inline: auto;
}
.auth-card .auth-title {
  margin: 0;
  font-size: clamp(1.25rem, 4vw, 1.6rem);
}
</style>
