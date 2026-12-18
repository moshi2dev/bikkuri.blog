<script setup lang="ts">
import Card from "primevue/card";
import ActionBar from "./ActionBar.vue";

defineProps<{ actionsLabel: string }>();
defineEmits<{ submit: [] }>();
</script>

<template>
  <Card>
    <template #content>
      <form @submit.prevent="$emit('submit')">
        <slot />
        <ActionBar :aria-label="actionsLabel">
          <template #end><slot name="actions" /></template>
        </ActionBar>
      </form>
    </template>
  </Card>
</template>
