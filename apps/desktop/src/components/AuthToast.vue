<script setup lang="ts">
import Toast from "primevue/toast";
import { useToast } from "primevue/usetoast";
import { watchEffect } from "vue";
import { sessionError } from "../lib/session";
import { statusNotice } from "../lib/signIn";

const toast = useToast();

watchEffect(
  () => {
    toast.removeGroup("auth");
    if (sessionError.value) {
      toast.add({ group: "auth", severity: "error", summary: sessionError.value, life: 9000 });
    } else if (statusNotice.value) {
      toast.add({ group: "auth", ...statusNotice.value, life: 6500 });
    }
  },
  { flush: "post" },
);
</script>

<template>
  <Toast
    group="auth"
    position="top-right"
    :breakpoints="{ '480px': { width: 'calc(100% - 2rem)', right: '1rem' } }"
  />
</template>
