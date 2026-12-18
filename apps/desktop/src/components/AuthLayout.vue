<script setup lang="ts">
import logo from "../../app-icon.svg";
</script>

<template>
  <div class="auth-page">
    <header class="auth-brand">
      <img :src="logo" alt="" width="30" height="30" />
      <span>bikkuri.blog</span>
    </header>
    <main class="auth-main" :class="{ 'auth-main--split': $slots.intro }">
      <slot name="intro" />
      <slot />
    </main>
  </div>
</template>

<style scoped>
.auth-page {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-rows: auto 1fr;
  min-height: 100dvh;
  padding: clamp(1.25rem, 5vw, 3.5rem);
  box-sizing: border-box;
  overflow: clip;
  color: var(--p-text-color);
  background:
    radial-gradient(ellipse at 82% 18%, #fff 0%, transparent 38%),
    radial-gradient(ellipse at 15% 78%, #d6c8f9 0%, transparent 51%),
    radial-gradient(ellipse at 77% 75%, #d7e9f5 0%, transparent 48%), #f1edf8;
  font:
    1rem/1.6 system-ui,
    sans-serif;
}

.auth-page::before,
.auth-page::after {
  position: absolute;
  z-index: -1;
  pointer-events: none;
  content: "";
}

.auth-page::before {
  inset: 0;
  background:
    linear-gradient(90deg, #65548c20 1px, transparent 1px),
    linear-gradient(#65548c20 1px, transparent 1px);
  background-size: 2rem 2rem;
  mask-image: linear-gradient(150deg, #0000 4%, #000 50%, #0008 92%);
}

.auth-page::after {
  top: 18%;
  right: -16%;
  width: min(76vw, 58rem);
  aspect-ratio: 1;
  border-radius: 50%;
  border: 1px solid #fff;
  box-shadow:
    0 0 0 2.25rem #ffffff38,
    0 0 0 5rem #ffffff30,
    0 0 0 8rem #ffffff26;
}

.auth-brand {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  font-size: 1.1rem;
  font-weight: 740;
  letter-spacing: -0.04em;
}

.auth-brand img {
  border-radius: 0.5rem;
}

.auth-main {
  display: grid;
  align-content: center;
  align-items: center;
  justify-items: center;
  gap: clamp(1.5rem, 6vw, 5rem);
  width: min(100%, 64rem);
  margin-inline: auto;
  padding-block: clamp(2.5rem, 8vh, 6rem);
}

:slotted(.auth-hero-title) {
  margin: 0;
  font-size: clamp(3rem, 8.4vw, 7rem);
  font-weight: 800;
  line-height: 1.04;
  letter-spacing: -0.08em;
}

@media (min-width: 48rem) {
  .auth-main--split {
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  }

  .auth-main--split :slotted(.auth-hero-title) {
    justify-self: start;
  }
}
</style>
