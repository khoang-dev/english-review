<script setup lang="ts">
/** Round button with an icon on the 3D picture. */
defineProps<{ label: string }>()
</script>

<template>
  <button
    type="button"
    :aria-label="label"
    class="pointer-events-auto grid size-11 shrink-0 place-items-center rounded-full bg-dusk-950/80 text-lg text-white ring-1 ring-white/15 transition-colors hover:bg-dusk-700 active:bg-dusk-700"
  >
    <slot />
  </button>
</template>
