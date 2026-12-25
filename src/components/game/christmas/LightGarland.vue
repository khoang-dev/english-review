<script setup lang="ts">
/** The words of a game as a string of lights: one bulb is lit for every word on the tree. */
const props = defineProps<{ total: number; results: boolean[] }>()

const colors = [
  'fill-rose-400 text-rose-400',
  'fill-sun-300 text-sun-300',
  'fill-emerald-400 text-emerald-400',
  'fill-sky-400 text-sky-400',
]
const STEP = 18

function look(i: number) {
  if (props.results[i]) return `${colors[i % colors.length]} drop-shadow-[0_0_4px_currentColor]`
  if (props.results[i] === false) return 'fill-night-200'
  return i === props.results.length ? 'fill-night-700 stroke-sun-300' : 'fill-night-700'
}
</script>

<template>
  <svg
    :viewBox="`0 0 ${total * STEP} 24`"
    class="h-6 w-auto min-w-0 overflow-visible"
    role="img"
    :aria-label="`Word ${Math.min(results.length + 1, total)} of ${total}`"
  >
    <path
      :d="`M0 4 ${Array.from({ length: total }, () => `q${STEP / 2} 7 ${STEP} 0`).join(' ')}`"
      class="fill-none stroke-night-200/60"
    />
    <g
      v-for="i in total"
      :key="i"
      :class="['transition-colors duration-500', look(i - 1)]"
      :transform="`translate(${(i - 0.5) * STEP} 7.5)`"
    >
      <rect x="-1.8" y="-1" width="3.6" height="3" rx="0.6" class="fill-night-200 stroke-none" />
      <path d="M0 13 C-5 9 -4.4 2 0 2 C4.4 2 5 9 0 13 Z" stroke-width="1.2" />
    </g>
  </svg>
</template>
