<script setup lang="ts">
import { computed } from 'vue'
import { CheckCircleFilled, ClockCircleFilled, RiseOutlined } from '@ant-design/icons-vue'
import StatTile from '@/components/ui/StatTile.vue'
import { formatLongDate, formatShortDate } from '@/utils/date'
import { PLAN_END } from '@/utils/plan'
import type { PaceSummary } from '@/utils/pace'
import { oneDecimal } from './format'

/** What it takes to finish the current course by the deadline, and an honest word on how it's going. */
const props = defineProps<{
  pace: PaceSummary
  /** The course to finish first; undefined when all are done. */
  course?: string
}>()

/** From this many parts a day, the plain number needs a word of advice with it. */
const HEAVY_PER_DAY = 10

const deadline = formatShortDate(PLAN_END)
const needed = computed(() => oneDecimal(props.pace.requiredPerDay))
const partsCount = (n: number) => `${n} ${n === 1 ? 'part' : 'parts'}`

const stats = computed(() => [
  { label: 'parts a day needed', value: props.pace.remaining ? needed.value : '0' },
  { label: 'parts left', value: props.pace.remaining },
  { label: props.pace.daysLeft === 1 ? 'day left' : 'days left', value: props.pace.daysLeft },
])

const status = computed(() => {
  const p = props.pace
  if (p.status === 'done')
    return { good: true, icon: CheckCircleFilled, title: 'All parts completed', detail: '' }

  const advice =
    p.requiredPerDay >= HEAVY_PER_DAY
      ? ' That is a lot for one day, so start with the parts that matter most to you.'
      : ''
  if (p.willMiss) {
    const recent = p.projectedFinish
      ? `At your last-7-days pace (${oneDecimal(p.recentPerDay ?? 0)} a day) you would finish on ${formatLongDate(p.projectedFinish)}.`
      : 'No parts completed recently.'
    return {
      good: false,
      icon: ClockCircleFilled,
      title: `You may not finish ${props.course} by ${deadline}`,
      detail: `${recent} Finishing on time takes ${needed.value} parts a day.${advice}`,
    }
  }
  if (p.status === 'behind')
    return {
      good: false,
      icon: ClockCircleFilled,
      title: `Behind target by ${partsCount(Math.round(-p.gap))}`,
      detail: `Catch up with ${needed.value} parts a day until ${deadline}.${advice}`,
    }
  const ahead = p.status === 'ahead'
  return {
    good: true,
    icon: ahead ? RiseOutlined : CheckCircleFilled,
    title: ahead
      ? `Ahead of target by ${partsCount(Math.round(p.gap))}`
      : 'On track for the deadline',
    detail: `Keep ${needed.value} parts a day to finish by ${deadline}.`,
  }
})
</script>

<template>
  <h3 v-if="course" class="-mb-2 font-bold text-slate-900">
    Goal: finish {{ course }} by {{ deadline }}
  </h3>
  <div class="grid grid-cols-3 gap-2">
    <StatTile v-for="stat in stats" :key="stat.label" :label="stat.label" :value="stat.value" />
  </div>
  <div
    :class="[
      'flex gap-2.5 rounded-2xl p-3 text-sm',
      status.good ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900',
    ]"
  >
    <component
      :is="status.icon"
      :class="[
        'mt-0.5 shrink-0 self-start text-base',
        status.good ? 'text-emerald-600!' : 'text-amber-500!',
      ]"
    />
    <div class="min-w-0">
      <p class="font-bold">{{ status.title }}</p>
      <p v-if="status.detail">{{ status.detail }}</p>
    </div>
  </div>
</template>
