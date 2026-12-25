<script setup lang="ts">
import { computed } from 'vue'

type Tone = 'brand' | 'success' | 'warning' | 'danger' | 'sun'

const props = withDefaults(
  defineProps<{
    /** 0–100. */
    percent: number
    /** What is measured, for screen readers. */
    label: string
    tone?: Tone
    size?: 'sm' | 'md'
    /** On a coloured background: a see-through track. */
    onColor?: boolean
  }>(),
  { tone: 'brand', size: 'md', onColor: false },
)

const fill: Record<Tone, string> = {
  brand: 'bg-brand-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-400',
  danger: 'bg-rose-400',
  sun: 'bg-sun-400',
}

const value = computed(() => Math.min(100, Math.max(0, Math.round(props.percent))))
</script>

<template>
  <div
    role="progressbar"
    :aria-label="label"
    :aria-valuenow="value"
    aria-valuemin="0"
    aria-valuemax="100"
    :class="[
      'w-full overflow-hidden rounded-full',
      size === 'sm' ? 'h-2' : 'h-3',
      onColor ? 'bg-white/20' : 'bg-slate-100',
    ]"
  >
    <!-- Width is a runtime percentage → dynamic :style is the documented exception -->
    <div
      :class="[
        'h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none',
        fill[tone],
      ]"
      :style="{ width: `${value}%` }"
    />
  </div>
</template>
