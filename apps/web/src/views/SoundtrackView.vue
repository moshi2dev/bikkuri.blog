<script setup lang="ts">
import { ref } from "vue";
import { isLocalBrowser } from "../auth/local-browser";
import ArticlePlayer from "../soundtrack/ArticlePlayer.vue";
import { demoArticles, performanceTopic } from "../soundtrack/demo";

const articles = isLocalBrowser()
  ? demoArticles
  : demoArticles.filter((demo) => performanceTopic(demo));
const article = ref(demoArticles[0]);
</script>

<template>
  <main class="page">
    <header class="masthead">
      <span class="wordmark">bikkuri.blog</span>
      <RouterLink class="pill" to="/">ホーム</RouterLink>
    </header>
    <div class="demo">
      <h1>記事の選曲デモ</h1>
      <label v-if="articles.length > 1" class="controls picker">
        記事
        <select v-model="article">
          <option v-for="demo in articles" :key="demo.id" :value="demo">{{ demo.title }}</option>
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
    </div>
  </main>
</template>

<style scoped>
.demo {
  width: min(100%, 44rem);
  margin: clamp(2rem, 8vw, 5rem) auto 0;
}

.picker {
  margin-block: 1.25rem;
}
</style>
