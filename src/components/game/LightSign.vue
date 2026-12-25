<script setup lang="ts">
import type { Component } from 'vue'
import { EyeFilled, StopFilled, ThunderboltFilled } from '@ant-design/icons-vue'
import type { Light } from '@/game/redLight/engine'

/** Says what the light is in words too, not only in colour. */
defineProps<{ light: Light }>()

const view: Record<Light, { icon: Component; text: string; class: string }> = {
  green: { icon: ThunderboltFilled, text: 'Green light, run!', class: 'bg-emerald-600 text-white' },
  turning: { icon: EyeFilled, text: 'Careful, stop!', class: 'bg-sun-400 text-sun-900' },
  red: { icon: StopFilled, text: "Red light, don't move!", class: 'bg-rose-600 text-white' },
}
</script>

<template>
  <p
    :class="[
      'flex h-10 items-center gap-2 rounded-full px-5 text-base font-extrabold',
      view[light].class,
    ]"
  >
    <component :is="view[light].icon" /> {{ view[light].text }}
  </p>
</template>
