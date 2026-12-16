<template>
  <div class="page">
    <header class="controls">
      <span class="wordmark">bikkuri.blog</span>
      <slot name="actions" />
    </header>
    <main class="workspace"><slot /></main>
  </div>
</template>

<style scoped>
header {
  justify-content: space-between;
  align-items: baseline;
  padding-block: var(--space-sm) var(--space-md);
  border-bottom: 1px solid var(--line);
}

.workspace {
  width: min(100%, 44rem);
  margin: clamp(1.5rem, 5vw, 3rem) auto;
}
</style>
