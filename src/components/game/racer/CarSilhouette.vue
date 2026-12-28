<script setup lang="ts">
import type { CarId } from '@/game/racer/types'

/** Small side view of a car, in the colour of the text around it. */
defineProps<{ car: CarId }>()

interface Shape {
  /** Outline with the windows cut out; the ground is at y = 22, the nose on the right. */
  body: string
  wheels: { x: number; radius: number }[]
}

const shapes: Record<CarId, Shape> = {
  supercar: {
    body: 'M2.5 9.6 9 10.4C14 9 19 5.6 27 5.2c7 0 11 3 15 5.6 7 .8 14 2 18.4 5 1.4 1 1.6 3 .6 3.4H3.6C2 17 1.8 12 2.5 9.6ZM22 10.4h15.6C34.6 8.4 32 7 28 7c-2.8 0-4.6 1.4-6 3.4Z',
    wheels: [
      { x: 13.5, radius: 4.3 },
      { x: 50, radius: 4.1 },
    ],
  },
  muscle: {
    body: 'M2.8 10.2 13 9.6C16 6.6 19 4.6 23 4.4h6c4 .2 7 3 9.6 5.6L59 11c2.4.4 3 2 2.8 4l-.4 3.6H2.6C1.8 16 2 12 2.8 10.2ZM18 9.8h16.6C32.6 7.8 31 6.2 28.4 6.2H23c-2 0-3.6 1.6-5 3.6Z',
    wheels: [
      { x: 13.5, radius: 4.4 },
      { x: 49, radius: 4.4 },
    ],
  },
  convertible: {
    body: 'M3 11.6C8 10.2 14 10 18.6 10.2l1-2.2c.5-1 2.4-1 2.8 0l.9 2.6h5.2l1-2.4c.5-1 2.3-1 2.7 0l.9 2.6h3.6L31.4 5.2l1.4-.6L40 11c8 .2 15 1 19.4 3 2 1 2.4 4 1.2 5H3.4C1.8 17 1.8 13.2 3 11.6Z',
    wheels: [
      { x: 13.5, radius: 4.2 },
      { x: 49.5, radius: 4.2 },
    ],
  },
  offroader: {
    body: 'M2 6.4h2.6V4.6C4.6 3.2 5.4 2.6 6.6 2.6h27.8c1.2 0 1.8.4 2.4 1.4L40.4 9.6 56 10.4c1.6.2 2.4 1 2.4 2.6V17H4.6v-3H2ZM8.2 5v5h11.4V5Zm14 0v5h14.2L33.4 5Z',
    wheels: [
      { x: 14, radius: 5.2 },
      { x: 48, radius: 5.2 },
    ],
  },
  formula: {
    body: 'M1.6 6.4h9v2.2H7.4l1 4.6L20 11.2 25.6 6c1.4-1 3-.6 3.6.8l1.2 3.4h7.2c.6-2 2.8-2.2 3.6-.2l.6 1.8c7 .8 13 2.8 18 5.4l3 1.4v1.6H52l-2-1.6H4.6V8.6h-3Z',
    wheels: [
      { x: 11.5, radius: 5 },
      { x: 49, radius: 4.8 },
    ],
  },
  camper: {
    body: 'M15 2.2 40 .8c.8 0 1 .6 1 1.4h6c3.6 0 5.4 1.6 6.8 4.6l3.4 6.4c.8 1.4.8 4 .4 5.8H5.4C4.6 15 4.6 9 5.2 5c.4-2 1.6-2.8 3.6-2.8ZM9 5.8v5h9.4v-5Zm12 0v5h10v-5Zm12.6 0v5h9.8v-5Zm12.4 0v5h7.2l-2-3.8c-.4-.8-1-1.2-2-1.2Z',
    wheels: [
      { x: 14.5, radius: 4 },
      { x: 47, radius: 4 },
    ],
  },
}
</script>

<template>
  <svg viewBox="0 0 64 23" class="fill-current" aria-hidden="true">
    <path :d="shapes[car].body" fill-rule="evenodd" />
    <g
      v-for="{ x, radius } in shapes[car].wheels"
      :key="x"
      :transform="`translate(${x} ${22 - radius})`"
    >
      <!-- The dark ring sets the wheel off from the body -->
      <circle :r="radius + 0.9" class="fill-dusk-950" />
      <circle :r="radius" />
      <circle :r="radius * 0.45" class="fill-dusk-950" />
    </g>
  </svg>
</template>
