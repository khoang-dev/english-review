<script setup lang="ts">
/** A number with its label under it; use inside a grid of 2–3. */
defineProps<{ label: string; value: string | number }>()
</script>

<template>
  <div class="flex min-w-0 flex-col rounded-2xl bg-canvas px-3 py-2.5">
    <span class="text-xl leading-tight font-extrabold text-slate-900 tabular-nums">{{
      value
    }}</span>
    <span class="text-xs text-slate-600">{{ label }}</span>
  </div>
</template>
