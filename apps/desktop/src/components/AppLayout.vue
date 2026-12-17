<template>
  <div class="mx-auto max-w-[58rem] p-[clamp(1rem,4vw,2rem)]">
    <header
      class="justify-between pt-2 pb-3 border-0 border-b border-solid border-(--p-surface-300) flex flex-wrap items-center gap-x-3 gap-y-2"
    >
      <strong>bikkuri.blog</strong>
      <slot name="actions" />
    </header>
    <main class="mx-auto my-[clamp(1.5rem,5vw,3rem)] max-w-[44rem] [&_h1]:mt-0 [&_h1]:mb-[1.35rem]">
      <slot />
    </main>
  </div>
</template>
