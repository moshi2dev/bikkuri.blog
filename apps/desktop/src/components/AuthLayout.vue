<script setup lang="ts">
import logo from "../../src-tauri/icons/128x128.png?inline";
</script>

<template>
  <div class="auth-page">
    <header class="auth-brand">
      <img :src="logo" alt="" width="30" height="30" />
      <span>bikkuri.blog</span>
    </header>
    <main
      class="auth-main"
      :class="{ 'auth-main--split': $slots.intro, 'auth-main--landing': $slots.install }"
    >
      <div v-if="$slots.intro" class="auth-intro"><slot name="intro" /></div>
      <div v-if="$slots.install" class="auth-login"><slot /></div>
      <slot v-else />
      <div v-if="$slots.install" class="auth-install"><slot name="install" /></div>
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

.auth-brand {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  font-size: 1.1rem;
  font-weight: 740;
  letter-spacing: -0.04em;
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

.auth-intro {
  min-width: 0;
  max-width: 100%;
}

.auth-main--landing {
  grid-template-areas:
    "intro"
    "login"
    "install";
  grid-template-columns: minmax(0, 1fr);
  gap: clamp(1.5rem, 6vw, 3rem);
}
.auth-login {
  display: flex;
  justify-content: center;
  min-width: 0;
  width: min(100%, 26rem);
}
.auth-install {
  min-width: 0;
  width: min(100%, 36rem);
  justify-self: center;
}

@media (min-width: 48rem) {
  .auth-main--split {
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  }

  .auth-main--split .auth-intro {
    justify-self: start;
    font-size: clamp(2rem, 5vw, 3.75rem);
  }

  .auth-main--landing {
    grid-template-areas:
      "intro login"
      "intro install";
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
    align-items: stretch;
    justify-items: stretch;
  }
  .auth-main--landing .auth-intro {
    grid-area: intro;
    align-self: center;
  }
  .auth-main--landing .auth-login {
    grid-area: login;
    justify-content: flex-end;
    align-items: flex-start;
    justify-self: end;
    width: 100%;
  }
  .auth-main--landing .auth-login :deep(.auth-card) {
    margin-inline: 0;
  }
  .auth-main--landing .auth-install {
    grid-area: install;
    align-self: end;
    width: 100%;
  }
}
</style>
