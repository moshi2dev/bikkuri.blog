<script setup lang="ts">
defineProps<{ color?: string }>();
</script>

<template>
  <svg
    class="bang"
    aria-hidden="true"
    viewBox="0 0 24 24"
    width="20"
    height="20"
    :fill="color ?? 'currentColor'"
  >
    <path
      d="M13 1.5 14.8 7l5-2.7-1.4 5.4 4.1 2.8-5.2 1.6.9 5.8-4.7-3-3 5.6-1.9-5.7-5.6 2 2.4-5.3L1 10l5.9-.9-.2-5.6 4 3.4Z"
    />
    <path d="m12 8 .9 2.2 2.6.3-1.9 1.7.5 2.6-2.3-1.3-2.3 1.2.5-2.5-1.9-1.8 2.6-.3Z" fill="#fff" />
  </svg>
</template>

<style scoped>
.bang {
  flex: none;
}
</style>
