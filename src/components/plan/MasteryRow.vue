<script lang="ts">
export type MasteryStatus = 'review' | 'improving' | 'solid'
</script>

<script setup lang="ts">
import ProgressBar from '@/components/ui/ProgressBar.vue'

/** How well one mistake type is known, from practice results. */
defineProps<{
  label: string
  mistakes: number
  percent: number
  status: MasteryStatus
  /** Off when every row has the same status and the list says it once. */
  showStatus: boolean
}>()

const config = {
  review: { label: 'Needs review', pill: 'bg-rose-50 text-rose-700', bar: 'danger' },
  improving: { label: 'Improving', pill: 'bg-amber-50 text-amber-800', bar: 'warning' },
  solid: { label: 'Solid', pill: 'bg-emerald-50 text-emerald-800', bar: 'success' },
} as const
</script>

<template>
  <li class="flex flex-col gap-1.5">
    <div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm">
      <span class="font-bold text-slate-800">{{ label }}</span>
      <span class="flex items-center gap-2 text-slate-600">
        <span v-if="mistakes">{{ mistakes }} {{ mistakes === 1 ? 'mistake' : 'mistakes' }}</span>
        <span
          v-if="showStatus"
          :class="['rounded-full px-2 py-0.5 text-xs font-bold', config[status].pill]"
        >
          {{ config[status].label }}
        </span>
        <span class="min-w-9 text-right font-bold text-slate-800 tabular-nums">{{ percent }}%</span>
      </span>
    </div>
    <ProgressBar :percent="percent" :label="label" :tone="config[status].bar" size="sm" />
  </li>
</template>
