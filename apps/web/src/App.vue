<template>
  <RouterView />
</template>

<style>
:root {
  color-scheme: light;
  --paper: #f6f3ed;
  --surface: #fffdf9;
  --ink: #241d32;
  --accent: #593885;
  --line: #d5cddd;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font:
    1rem/1.6 system-ui,
    sans-serif;
  overflow-wrap: anywhere;
}

.page {
  width: min(100%, 58rem);
  margin-inline: auto;
  padding: clamp(1rem, 4vw, 2.75rem);
}

.page-heading {
  justify-content: space-between;
  margin-bottom: 1.5rem;
}

.page-heading h1 {
  margin: 0;
  font-size: clamp(1.75rem, 5vw, 2.75rem);
  line-height: 1.15;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
}

.panel {
  margin-block: 1rem;
  padding: clamp(0.875rem, 3vw, 1.5rem);
  border: 1px solid var(--line);
  border-radius: 1rem;
  background: var(--surface);
}

.panel > h2:first-child {
  margin-top: 0;
}

button,
select,
textarea {
  max-width: 100%;
  min-height: 2.75rem;
  padding: 0.5rem 0.875rem;
  border: 1px solid var(--line);
  border-radius: 0.625rem;
  background: var(--surface);
  color: inherit;
  font: inherit;
}

button:not(:disabled) {
  cursor: pointer;
}

button:not(:disabled):hover {
  border-color: var(--accent);
}

button:disabled {
  opacity: 0.6;
}

textarea {
  width: 100%;
  resize: vertical;
}

a {
  color: var(--accent);
  text-underline-offset: 0.17em;
}

:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}

[role="alert"] {
  color: #9c273f;
}
</style>
