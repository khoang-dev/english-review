<script setup lang="ts">
import type { Paint } from '@/game/racer/types'

/** The paints of a car to pick from; dots in the real colours, with the second colour as a stripe. */
defineProps<{ paints: Paint[]; chosen: number }>()
defineEmits<{ choose: [index: number] }>()
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-2" role="group" aria-label="Paint">
    <!-- Seven just fit into a small phone when they use the edge of the panel too -->
    <div
      :class="[
        'flex',
        paints.length > 6
          ? '-mx-3 w-[calc(100%+1.5rem)] md:mx-0 md:w-full md:flex-wrap'
          : '-ml-1.5',
      ]"
    >
      <button
        v-for="(paint, i) in paints"
        :key="paint.name"
        type="button"
        :aria-label="paint.name"
        :aria-pressed="i === chosen"
        class="grid h-11 w-11 place-items-center"
        @click="$emit('choose', i)"
      >
        <svg
          viewBox="0 0 32 32"
          :class="[
            'size-8 rounded-full ring-2 ring-offset-2 ring-offset-dusk-950 transition motion-reduce:transition-none',
            i === chosen ? 'ring-ember-300' : 'scale-88 ring-transparent',
          ]"
        >
          <circle cx="16" cy="16" r="16" :fill="paint.color" />
          <path v-if="paint.accent" d="M19 0h5L13 32H8Z" :fill="paint.accent" />
          <!-- Shine; matt paint has none -->
          <ellipse
            v-if="paint.finish !== 'matte'"
            cx="11"
            cy="8"
            rx="7"
            ry="3.6"
            transform="rotate(-32 11 8)"
            class="fill-white/60"
          />
          <circle cx="16" cy="16" r="15.5" class="fill-none stroke-white/30" />
        </svg>
      </button>
    </div>
    <p class="min-w-0 text-sm leading-tight font-bold">{{ paints[chosen]?.name }}</p>
  </div>
</template>
