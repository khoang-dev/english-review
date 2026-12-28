<script setup lang="ts">
import { computed } from 'vue'
import { FireFilled, WarningFilled } from '@ant-design/icons-vue'
import ProgressBar from '@/components/ui/ProgressBar.vue'
import { formatLongDate, formatShortDate, todayKey } from '@/utils/date'
import { DAILY_GOAL } from '@/utils/goal'
import { PLAN_END, PLAN_LENGTH, PLAN_ORIGINAL_END, PLAN_START } from '@/utils/plan'

/** Where you are in the Oct–Jan plan: day, streak, progress and one encouraging line. */
const props = defineProps<{
  /** Plan days so far, today included. */
  elapsed: number
  streak: number
  /** Plan days with a lesson or practice. */
  activeDays: number
  /** The streak goes on although yesterday was missed. */
  restedYesterday: boolean
  /** Exercises answered today, for the daily goal. */
  doneToday: number
  lessonCount: number
}>()

const percent = computed(() => Math.round((props.elapsed / PLAN_LENGTH) * 100))
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

const encouragement = computed(() => {
  const today = todayKey()
  if (today < PLAN_START) return `Your plan starts on ${formatShortDate(PLAN_START)}.`
  if (today > PLAN_END) return `You finished the plan and were active on ${days(props.activeDays)}.`
  const left = DAILY_GOAL - props.doneToday
  if (left <= 0)
    return props.streak > 1
      ? `${days(props.streak)} in a row. Lovely work, keep it going!`
      : 'Today counts. Come back tomorrow to make it a streak!'
  if (props.doneToday) return `Good start! ${left} more and today counts for your streak.`
  if (props.restedYesterday)
    return `Yesterday was your rest day. Today's session keeps your ${props.streak}-day streak.`
  if (props.streak) return `Today's session keeps your ${props.streak}-day streak alive.`
  if (props.activeDays)
    return `You have shown up on ${days(props.activeDays)} already. Today can be the next one.`
  return 'Any day is a good day to start. Try the first step below.'
})
</script>

<template>
  <section class="flex flex-col gap-3 rounded-3xl bg-brand-600 p-4 text-white sm:p-6">
    <div class="flex items-center justify-between gap-3">
      <h1 class="text-2xl font-extrabold sm:text-3xl">Day {{ elapsed }} of {{ PLAN_LENGTH }}</h1>
      <span
        class="flex shrink-0 items-center gap-1.5 rounded-full bg-sun-400 px-3 py-1 text-sm font-extrabold text-sun-900"
      >
        <FireFilled /> {{ streak ? `${streak}-day streak` : 'Start a streak' }}
      </span>
    </div>

    <p class="flex gap-2.5 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
      <WarningFilled class="mt-0.5 shrink-0 self-start text-base text-amber-500!" />
      <span class="min-w-0">
        <strong class="font-bold">Timeline extended</strong> from
        {{ formatLongDate(PLAN_ORIGINAL_END) }} to {{ formatLongDate(PLAN_END) }}.
      </span>
    </p>

    <p class="text-base font-semibold">{{ encouragement }}</p>

    <div class="flex items-center gap-3">
      <ProgressBar :percent="percent" label="Plan progress" tone="sun" on-color />
      <span class="text-sm font-bold tabular-nums">{{ percent }}%</span>
    </div>

    <p class="flex flex-wrap justify-between gap-x-3 text-sm">
      <span
        >{{ activeDays }} of {{ days(elapsed) }} active, {{ lessonCount }}
        {{ lessonCount === 1 ? 'lesson' : 'lessons' }}</span
      >
      <span>Ends {{ formatShortDate(PLAN_END) }}</span>
    </p>
  </section>
</template>
