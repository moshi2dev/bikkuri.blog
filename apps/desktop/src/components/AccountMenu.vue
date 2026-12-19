<script setup lang="ts">
import { ChevronDown, UserRound } from "@lucide/vue";
import Button from "primevue/button";
import Menu from "primevue/menu";
import { useId, useTemplateRef } from "vue";
import { useRouter } from "vue-router";

const router = useRouter();
const menu = useTemplateRef<InstanceType<typeof Menu>>("menu");
const id = useId();
const items = [{ label: "設定", command: () => router.push({ name: "settings" }) }];
</script>

<template>
  <Button
    severity="secondary"
    aria-haspopup="menu"
    :aria-controls="id"
    @click="menu?.toggle($event)"
  >
    <UserRound /> アカウント <ChevronDown />
  </Button>
  <Menu ref="menu" :id="id" :model="items" popup aria-label="アカウント" />
</template>
