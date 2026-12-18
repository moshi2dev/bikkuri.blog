<script setup lang="ts">
import { CircleCheck, Share2 } from "@lucide/vue";
import Button from "primevue/button";
import Card from "primevue/card";
import InputText from "primevue/inputtext";
import ActionBar from "../components/ActionBar.vue";
import AppLayout from "../components/AppLayout.vue";
import AppLink from "../components/AppLink.vue";
import { createArticleLink } from "../lib/articleLinks";
import { useCopyArticleLink } from "../lib/useCopyArticleLink";

defineProps<{ address: string; relay?: string; title?: string }>();
const copy = useCopyArticleLink();
</script>

<template>
  <AppLayout title="記事を投稿しました">
    <Card>
      <template #title>
        <div class="published-title"><CircleCheck :size="24" aria-hidden="true" />{{ title }}</div>
      </template>
      <template #content>
        <div v-if="relay" class="share-url">
          <label for="published-share-url">共有リンク</label>
          <InputText
            id="published-share-url"
            :model-value="createArticleLink(address, relay)"
            readonly
            fluid
          />
        </div>
        <ActionBar>
          <AppLink :to="{ name: 'articles' }" severity="secondary" text>記事一覧へ</AppLink>
          <template #end>
            <Button v-if="relay" label="共有リンクをコピー" rounded @click="copy(address, relay)">
              <template #icon><Share2 :size="16" /></template>
            </Button>
          </template>
        </ActionBar>
      </template>
    </Card>
  </AppLayout>
</template>

<style scoped>
.published-title {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}
.published-title svg {
  flex: none;
  color: var(--p-green-700);
}
.share-url {
  display: grid;
  gap: 0.35rem;
  margin-block: 0.75rem;
}
</style>
