<script setup lang="ts">
import { computed } from 'vue'
import type { Component } from 'vue'
import { LikeFilled, RocketFilled, SmileFilled, TrophyFilled } from '@ant-design/icons-vue'
import ProgressBar from '@/components/ui/ProgressBar.vue'

/** End of a round: the score, a message that fits it, and what to do next (slot for buttons). */
const props = defineProps<{ score: number; total: number; noun?: string }>()

interface Level {
  icon: Component
  badge: string
  title: string
  text: string
}

const level = computed<Level>(() => {
  const ratio = props.total ? props.score / props.total : 0
  if (ratio === 1)
    return {
      icon: TrophyFilled,
      badge: 'bg-sun-100 text-sun-700',
      title: 'Perfect round!',
      text: 'You got every single one. Come back in a few days to keep them fresh.',
    }
  if (ratio >= 0.7)
    return {
      icon: LikeFilled,
      badge: 'bg-emerald-100 text-emerald-700',
      title: 'Great work!',
      text: 'Almost there. One more go at the ones you missed.',
    }
  if (ratio >= 0.4)
    return {
      icon: SmileFilled,
      badge: 'bg-brand-100 text-brand-700',
      title: 'Good progress!',
      text: 'You know a good part of these. Try the missed ones again while they are fresh.',
    }
  return {
    icon: RocketFilled,
    badge: 'bg-brand-100 text-brand-700',
    title: 'That was a tough one',
    text: 'Mistakes are how it sticks. Go through the missed ones again, it gets easier.',
  }
})
</script>

<template>
  <div class="flex grow flex-col items-center justify-center gap-5 py-6 text-center">
    <span
      :class="['grid size-24 place-items-center rounded-full text-5xl', level.badge]"
      aria-hidden="true"
    >
      <component :is="level.icon" />
    </span>
    <div class="flex max-w-sm flex-col gap-1.5">
      <h3 class="text-2xl font-extrabold text-slate-900">{{ level.title }}</h3>
      <p class="text-base text-slate-600">{{ level.text }}</p>
    </div>
    <div class="flex w-full max-w-xs flex-col gap-2">
      <p class="text-base font-bold text-slate-700">
        <span class="text-3xl font-black text-slate-900">{{ score }}</span> of {{ total }}
        {{ noun ?? 'correct' }}
      </p>
      <ProgressBar :percent="total ? (score / total) * 100 : 0" label="Score" tone="success" />
    </div>
    <div class="flex w-full max-w-xs flex-col gap-2">
      <slot />
    </div>
  </div>
</template>
