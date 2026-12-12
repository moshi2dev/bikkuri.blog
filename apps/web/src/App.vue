<template>
  <RouterView />
</template>

<style>
:root {
  color-scheme: light;
  --canvas: #f7f6f8;
  --surface: #fff;
  --surface-muted: #f3eff4;
  --surface-active: #ebe5ee;
  --ink: #222125;
  --ink-muted: #695f6c;
  --accent: #8b2c59;
  --line: #dedade;
  --focus-line: #625568;
  --radius-control: 0.8rem;
  --radius-surface: 1.35rem;
  --elevation: 0 2px 5px #29242d0a, 0 14px 34px #29242d12;
  --elevation-popover: 0 3px 7px #29242d0e, 0 16px 38px #29242d1e;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: var(--canvas);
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

.wordmark {
  font-size: clamp(1.1rem, 3.5vw, 1.375rem);
  font-weight: 750;
  letter-spacing: -0.04em;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
}

button,
select,
input,
textarea {
  max-width: 100%;
  min-height: 2.75rem;
  padding: 0.5rem 0.875rem;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface);
  color: inherit;
  font: inherit;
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
  background: var(--surface-muted);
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

.primary:not(:disabled):hover {
  border-color: #353f54;
  background: #353f54;
  color: white;
}

:focus {
  outline: none;
}

:is(input, select, textarea):focus-visible {
  border-color: var(--focus-line);
}

:is(button, summary):focus-visible {
  background: var(--surface-active);
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

a:focus-visible {
  background: var(--surface-active);
  text-decoration-thickness: 2px;
}

.primary:focus-visible {
  border-color: #443a49;
  background: #443a49;
}

[role="alert"] {
  color: #9c273f;
}
</style>
