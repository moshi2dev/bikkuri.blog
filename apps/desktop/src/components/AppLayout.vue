<template>
  <div class="page">
    <header class="masthead">
      <span class="wordmark">bikkuri.blog</span>
      <slot name="actions" />
    </header>
    <main class="workspace"><slot /></main>
  </div>
</template>

<style scoped>
.masthead {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.75rem;
  padding-block: 0.5rem 0.85rem;
  border-bottom: 1px solid var(--line);
}

.workspace {
  width: min(100%, 44rem);
  margin: clamp(1.5rem, 5vw, 3rem) auto;
}
</style>
