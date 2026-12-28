<script setup lang="ts">
import { FINISH, START, ZONES } from '@/game/racer/track'
import type { Zone } from '@/game/racer/track'

/** The whole race as a thin line: coast, tunnel, bridge and city, with you and your rivals on it. */
defineProps<{ progress: number; rivals: number[] }>()

const percent = (s: number) => Math.min(100, Math.max(0, ((s - START) / (FINISH - START)) * 100))

/** Drawn about as wide as they are on a phone, then stretched to fit. */
const drawings: Record<Zone, { box: number; path: string; stroke: string }> = {
  coast: {
    box: 100,
    path: 'M0 13C5 13 6 8 11 8s6 5 12 5 7-9 14-9 9 7 15 7 6-4 11-4 8 6 14 6 7-6 12-6 6 6 11 6',
    stroke: 'stroke-ember-300',
  },
  tunnel: { box: 27, path: 'M1 13V9.5A12.5 8.5 0 0 1 26 9.5V13', stroke: 'stroke-ember-500' },
  bridge: {
    box: 77,
    path: 'M0 9Q12 8 19 1.5V13M19 1.5Q38.5 16 58 1.5V13M58 1.5Q65 8 77 9M0 11.5H77',
    stroke: 'stroke-violet-300',
  },
  city: {
    box: 91,
    path: 'M2 13V8H9V4H16V10H22V1.5H30V7H36V11H43V3H50V8H57V5H65V1.5H71V9H78V6H85V13',
    stroke: 'stroke-lane-magenta',
  },
}
const zones = (Object.keys(drawings) as Zone[]).map((name) => {
  const from = percent(ZONES[name][0])
  return { name, from, width: percent(ZONES[name][1]) - from, ...drawings[name] }
})
const layers = ['ahead', 'driven'] as const
</script>

<template>
  <!-- All the :style are places along the race. A step is less than a pixel, so nothing has to be
       animated -->
  <div class="relative h-6 px-1.5" role="img" aria-label="Route: coast, tunnel, bridge, city">
    <div class="relative h-full">
      <div
        v-for="layer in layers"
        :key="layer"
        class="absolute inset-x-0 top-0 bottom-1"
        :style="
          layer === 'driven' && { clipPath: `inset(-2px ${(1 - progress) * 100}% -4px -2px)` }
        "
      >
        <svg
          v-for="zone in zones"
          :key="zone.name"
          :viewBox="`0 0 ${zone.box} 14`"
          preserveAspectRatio="none"
          :class="[
            'absolute top-0 h-4 fill-none stroke-[1.25]',
            layer === 'driven' ? zone.stroke : 'stroke-white/40',
          ]"
          :style="{ left: `${zone.from}%`, width: `${zone.width}%` }"
        >
          <path :d="zone.path" vector-effect="non-scaling-stroke" stroke-linejoin="round" />
        </svg>
        <div
          :class="[
            'absolute inset-x-0 bottom-0 h-0.5 rounded-full',
            layer === 'driven' ? 'bg-white' : 'bg-white/25',
          ]"
        />
      </div>
      <!-- As wide as the line, so moving by a percentage moves along it -->
      <div
        v-for="(rival, i) in rivals"
        :key="i"
        class="absolute inset-x-0 bottom-0.5"
        :style="{ transform: `translateX(${rival * 100}%)` }"
      >
        <span
          class="block size-1.5 -translate-x-1/2 rounded-full bg-dusk-200 ring-1 ring-dusk-950"
        />
      </div>
      <div
        class="absolute inset-x-0 -bottom-0.5"
        :style="{ transform: `translateX(${progress * 100}%)` }"
      >
        <span
          class="block size-3.5 -translate-x-1/2 rounded-full border-3 border-white bg-ember-500 shadow-md"
        />
      </div>
    </div>
  </div>
</template>
