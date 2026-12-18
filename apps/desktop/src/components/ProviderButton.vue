<script setup lang="ts">
import { ArrowRight } from "@lucide/vue";
import Button, { type ButtonProps } from "primevue/button";

defineProps<{
  name: string;
  logo: string;
  label?: string;
  primary?: boolean;
  size?: ButtonProps["size"];
}>();
</script>

<template>
  <Button
    fluid
    :severity="primary ? undefined : 'secondary'"
    :outlined="!primary"
    :size="size"
    rounded
    :lang="label ? undefined : 'en'"
  >
    <img
      :class="{ 'provider-mark--inverted': primary }"
      width="24"
      height="24"
      :src="logo"
      alt=""
    />
    {{ label ?? `Sign in with ${name}` }}
    <ArrowRight :size="18" />
  </Button>
</template>

<style scoped>
.provider-mark--inverted {
  filter: brightness(0) invert(1);
}
</style>
