<script setup lang="ts">
import { ref } from "vue";
import ArticlePlayer from "../soundtrack/ArticlePlayer.vue";
import { demoArticles, performanceTopic } from "../soundtrack/demo";

const article = ref(demoArticles[0]);
</script>

<template>
  <main class="page">
    <header class="controls page-heading">
      <h1>記事の選曲デモ</h1>
      <RouterLink to="/">ホーム</RouterLink>
    </header>
    <label class="controls">
      記事
      <select v-model="article">
        <option v-for="demo in demoArticles" :key="demo.id" :value="demo">{{ demo.title }}</option>
      </select>
    </label>
    <article class="panel">
      <h2>{{ article.title }}</h2>
      <p v-for="paragraph in article.paragraphs" :key="paragraph">{{ paragraph }}</p>
    </article>
    <ArticlePlayer
      :key="article.id"
      :article-id="article.id"
      :uses-pp="performanceTopic(article) !== null"
    />
  </main>
</template>
