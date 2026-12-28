<script setup lang="ts">
import { computed } from 'vue'

/** Round dial; it glows while nitro burns. Decoration, so it is silent for screen readers. */
const props = defineProps<{
  /** km/h, 0 to 400. */
  speed: number
  /** 0 to 1. */
  boost: number
}>()

const TOP_SPEED = 400
/** The arc goes from the lower left over the top to the lower right. */
const SWEEP = 240
const ARC = 'M16.7 85A50 50 0 1 1 103.3 85'
const TICKS = 8

const share = computed(() => Math.min(1, Math.max(0, props.speed / TOP_SPEED)))
</script>

<template>
  <div class="relative size-22 md:size-36" aria-hidden="true">
    <!-- Only its opacity changes, so the glow costs next to nothing -->
    <div
      class="absolute -inset-3 rounded-full bg-radial from-ember-500 from-40% to-transparent to-70% transition-opacity duration-200"
      :style="{ opacity: boost }"
    />
    <svg viewBox="0 0 120 120" class="absolute inset-0 size-full">
      <defs>
        <linearGradient id="speed-arc" x1="0" x2="1">
          <stop offset="0.1" class="[stop-color:var(--color-ember-300)]" />
          <stop offset="0.9" class="[stop-color:var(--color-ember-500)]" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="59.5" class="fill-dusk-950/80 stroke-white/15" />
      <path :d="ARC" class="fill-none stroke-white/15 stroke-[7]" stroke-linecap="round" />
      <line
        v-for="n in TICKS + 1"
        :key="n"
        x1="60"
        x2="60"
        y1="18"
        y2="22"
        :transform="`rotate(${((n - 1) / TICKS - 0.5) * SWEEP} 60 60)`"
        class="hidden stroke-white/50 stroke-[1.5] md:block"
      />
      <!-- Runtime values: how much of the arc is filled, and where its bright tip is -->
      <path
        :d="ARC"
        pathLength="100"
        class="fill-none stroke-[7] transition-[stroke-dashoffset] duration-150 ease-linear motion-reduce:transition-none"
        stroke="url(#speed-arc)"
        stroke-dasharray="100 200"
        :style="{ strokeDashoffset: 100 - share * 100 }"
      />
      <g
        class="origin-[60px_60px] transition-[rotate] duration-150 ease-linear motion-reduce:transition-none"
        :style="{ rotate: `${(share - 0.5) * SWEEP}deg` }"
      >
        <circle cx="60" cy="10" r="5" class="fill-white" />
      </g>
    </svg>
    <div class="absolute inset-0 grid content-center justify-items-center text-white">
      <span class="text-2xl leading-none font-black italic tabular-nums md:text-4xl">{{
        speed
      }}</span>
      <span class="text-xs font-bold text-dusk-200 md:text-sm">km/h</span>
    </div>
  </div>
</template>
