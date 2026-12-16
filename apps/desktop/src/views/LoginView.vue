<script setup lang="ts">
import { isTauri } from "@tauri-apps/api/core";
import { signIn, signingIn, statusMessage } from "../lib/signIn";
import { sessionError } from "../lib/session";
</script>

<template>
  <main>
    <h1>bikkuri.blog</h1>
    <button type="button" :disabled="!isTauri() || signingIn" @click="signIn">サインイン</button>
    <p v-if="statusMessage" role="status" aria-live="polite">{{ statusMessage }}</p>
    <p v-if="sessionError" role="alert">{{ sessionError }}</p>
  </main>
</template>
