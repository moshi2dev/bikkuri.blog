<script setup lang="ts">
import Card from "primevue/card";
import "../styles/auth.css";

defineProps<{ title: string }>();
</script>

<template>
  <Card class="auth-card" :pt="{ body: { class: 'auth-card-content' } }">
    <template #title><h1 class="auth-title">{{ title }}</h1></template>
    <template #content><slot /></template>
  </Card>
</template>
