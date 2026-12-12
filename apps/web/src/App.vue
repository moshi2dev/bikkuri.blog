<template>
  <RouterView />
</template>

<style>
:root {
  color-scheme: light;
  --paper: #f7f8fa;
  --surface: #fff;
  --ink: #14171e;
  --accent: #274ba1;
  --line: #dfe3eb;
  --shadow: 0 1px 2px #161e3010, 0 10px 28px #22345310, 0 24px 64px #2234530b;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background:
    radial-gradient(ellipse at 50% 44%, #eff3fb, transparent 64%) fixed,
    var(--paper);
  color: var(--ink);
  font:
    1rem/1.6 system-ui,
    sans-serif;
  overflow-wrap: anywhere;
}

.page {
  width: min(100%, 58rem);
  margin-inline: auto;
  padding: max(clamp(1rem, 3vw, 2rem), env(safe-area-inset-top))
    max(clamp(1rem, 4vw, 2rem), env(safe-area-inset-right)) max(1rem, env(safe-area-inset-bottom))
    max(clamp(1rem, 4vw, 2rem), env(safe-area-inset-left));
}

.masthead {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.wordmark {
  font-size: clamp(1.1rem, 3.5vw, 1.375rem);
  font-weight: 750;
  letter-spacing: -0.04em;
}

h1 {
  margin: 0 0 1rem;
  font-size: clamp(1.75rem, 6vw, 3rem);
  font-weight: 720;
  line-height: 1.15;
  letter-spacing: -0.045em;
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
  border: 1px solid #e9ecf3;
  border-radius: 1.5rem;
  background: var(--surface);
  box-shadow: var(--shadow);
}

.panel > h2:first-child {
  margin-top: 0;
}

button,
select,
input,
textarea,
.pill {
  max-width: 100%;
  min-height: 2.75rem;
  padding: 0.5rem 0.875rem;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  color: inherit;
  font: inherit;
}

.pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 650;
  text-decoration: none;
  box-shadow: var(--shadow);
}

.primary {
  border-color: var(--ink);
  background: var(--ink);
  color: white;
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
  border-radius: 1.25rem;
  resize: vertical;
}

a {
  color: var(--accent);
  text-underline-offset: 0.17em;
}

.primary:hover {
  border-color: #353f54;
  background: #353f54;
  color: white;
}

:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}

[role="alert"] {
  color: #9c273f;
}
</style>
