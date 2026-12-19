<script setup lang="ts">
import logo from "../../src-tauri/icons/128x128.png?inline";
</script>

<template>
  <div class="auth-page">
    <header class="auth-header">
      <div class="auth-brand">
        <img :src="logo" alt="" width="30" height="30" />
        <span>bikkuri.blog</span>
      </div>
      <slot name="actions" />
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
    radial-gradient(ellipse at 80% 12%, #fff 0%, transparent 47%),
    radial-gradient(ellipse at 15% 85%, #e3d8fc 0%, transparent 58%),
    radial-gradient(ellipse at 86% 76%, #dcedfa 0%, transparent 54%), #f7f5fc;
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
  background-image: radial-gradient(circle, #66509d54 1px, transparent 1.6px);
  background-size: 0.9rem 0.9rem;
  mask-image: radial-gradient(ellipse at 22% 84%, #000 5%, #000b 36%, transparent 76%);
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

.auth-header,
.auth-brand {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  font-size: 1.1rem;
  font-weight: 740;
  letter-spacing: -0.04em;
}
.auth-header {
  justify-content: space-between;
  flex-wrap: wrap;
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
  font-size: clamp(1.75rem, 7.5vw, 3.75rem);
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
    font-size: clamp(2rem, 5vw, 3.75rem);
  }
}
</style>
