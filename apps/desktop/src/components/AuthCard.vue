<script setup lang="ts">
import Card from "primevue/card";

defineProps<{ title?: string; positive?: boolean }>();
</script>

<template>
  <Card class="auth-card">
    <template v-if="title" #title>
      <div v-if="$slots.mark" class="auth-mark" :class="{ 'auth-mark--positive': positive }">
        <slot name="mark" />
      </div>
      <h1 class="auth-title">{{ title }}</h1>
    </template>
    <template #content><slot /></template>
  </Card>
</template>

<style scoped>
.auth-card {
  width: min(100%, 26rem);
  margin-inline: auto;
  border: 1px solid #fffd;
  background: #ffffff91;
  backdrop-filter: blur(10px);
  box-shadow:
    0 1px 1px #fff inset,
    0 18px 50px #34256824;
}
.auth-card :deep(.p-card-body) {
  gap: 1.25rem;
  padding: clamp(1.25rem, 5vw, 2rem);
}
.auth-title {
  margin: 0;
  font-size: clamp(1.6rem, 4vw, 2rem);
  line-height: 1.25;
  letter-spacing: -0.04em;
  text-align: center;
}
.auth-mark {
  display: grid;
  place-items: center;
  width: 4.25rem;
  aspect-ratio: 1;
  margin: 0 auto 1rem;
  border-radius: 50%;
  background: var(--p-surface-200);
  color: var(--p-text-color);
}
.auth-mark--positive {
  background: var(--p-green-100);
  color: var(--p-green-800);
  box-shadow: 0 0 0 0.45rem #fff9;
}
@media (prefers-reduced-motion: no-preference) {
  .auth-mark--positive {
    animation: auth-mark-in 360ms cubic-bezier(0.2, 0.75, 0.3, 1) both;
  }
  @keyframes auth-mark-in {
    from {
      opacity: 0;
      transform: scale(0.8);
    }
  }
}
</style>
