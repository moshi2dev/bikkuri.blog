<script setup lang="ts">
import Toolbar from "primevue/toolbar";
</script>

<template>
  <Toolbar class="bar">
    <template #start><slot /></template>
    <template #end><slot name="end" /></template>
  </Toolbar>
</template>

<style scoped>
.bar {
  background: transparent;
  border: 0;
  padding: 0;
}
.bar :deep(.p-toolbar-start),
.bar :deep(.p-toolbar-end) {
  max-width: 100%;
  flex-wrap: wrap;
  gap: 0.5rem 0.75rem;
}
.bar :deep(.p-toolbar-end) {
  justify-content: end;
}
</style>
