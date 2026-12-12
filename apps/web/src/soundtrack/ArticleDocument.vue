<script setup lang="ts">
import type { Article } from "../../shared/soundtrack/article";
import type { WebSource } from "../../shared/soundtrack/source";

defineProps<{ article: Article; sources: WebSource[] }>();
</script>

<template>
  <article class="document">
    <h2>{{ article.title }}</h2>
    <template v-for="(block, index) in article.blocks" :key="index">
      <h3 v-if="block.kind === 'heading'">{{ block.text }}</h3>
      <p v-else-if="block.kind === 'paragraph'">{{ block.text }}</p>
      <ul v-else>
        <li v-for="(item, itemIndex) in block.items" :key="itemIndex">{{ item }}</li>
      </ul>
    </template>
    <footer v-if="sources.length">
      <h3>出典</h3>
      <ol>
        <li v-for="source in sources" :key="source.url">
          <a :href="source.url" target="_blank" rel="noopener noreferrer">{{
            source.title || source.url
          }}</a>
        </li>
      </ol>
    </footer>
  </article>
</template>

<style scoped>
.document {
  margin-block: clamp(2.25rem, 6vw, 4rem);
  line-height: 1.85;
}

h2 {
  margin: 0 0 1.5rem;
  font-size: clamp(1.65rem, 5vw, 2.45rem);
  line-height: 1.35;
  text-wrap: balance;
}

h3 {
  margin-block: 1.8em 0.45em;
  font-size: 1.15rem;
  line-height: 1.5;
}

p,
ul {
  margin-block: 0 1em;
}

li + li {
  margin-top: 0.3em;
}

footer {
  margin-top: 2rem;
  padding-top: 0.75rem;
  border-top: 1px solid var(--line);
  font-size: 0.875rem;
}

footer h3 {
  margin-top: 0;
  font-size: inherit;
}
</style>
