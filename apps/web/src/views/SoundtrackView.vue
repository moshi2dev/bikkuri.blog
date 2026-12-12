<script setup lang="ts">
import { ref } from "vue";
import ArticlePlayer from "../soundtrack/ArticlePlayer.vue";
import { demoArticles, performanceTopic } from "../soundtrack/demo";

const article = ref(demoArticles[0]);
</script>

<template>
  <main>
    <RouterLink to="/">ホーム</RouterLink>
    <label>
      記事
      <select v-model="article">
        <option v-for="demo in demoArticles" :key="demo.id" :value="demo">{{ demo.title }}</option>
      </select>
    </label>
    <article>
      <h1>{{ article.title }}</h1>
      <p v-for="paragraph in article.paragraphs" :key="paragraph">{{ paragraph }}</p>
    </article>
    <ArticlePlayer
      :key="article.id"
      :article-id="article.id"
      :uses-pp="performanceTopic(article) !== null"
    />
  </main>
</template>

<style scoped>
main {
  max-width: 42rem;
  margin: 3rem auto;
  padding: 0 1rem;
  line-height: 1.7;
}

label {
  display: block;
  margin-top: 0.75rem;
}
</style>
