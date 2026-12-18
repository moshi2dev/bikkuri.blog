<script setup lang="ts">
import type { Article } from "../lib/articles";
import InfoValue from "./InfoValue.vue";

defineProps<{ article: Article; tipRecipient?: string }>();
const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  dateStyle: "short",
  timeStyle: "short",
});
</script>

<template>
  <small>
    <time :datetime="article.updatedAt.toISOString()">
      {{ dateFormat.format(article.updatedAt) }}
    </time>
    <InfoValue label="著者の公開鍵" :value="article.pubkey">
      <template v-if="tipRecipient" #default>
        <dl class="article-identifiers">
          <dt>著者の公開鍵</dt>
          <dd><code>{{ article.pubkey }}</code></dd>
          <dt>びっくりバンの送金先</dt>
          <dd><code>{{ tipRecipient }}</code></dd>
        </dl>
      </template>
    </InfoValue>
  </small>
</template>

<style scoped>
small {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--p-text-muted-color);
}

.article-identifiers {
  max-width: min(19rem, 70vw);
  margin: 0;
  overflow-wrap: anywhere;
}

.article-identifiers dt {
  font-weight: 650;
}

.article-identifiers dd {
  margin: 0;
}

.article-identifiers dd + dt {
  margin-block-start: 0.5rem;
}
</style>
