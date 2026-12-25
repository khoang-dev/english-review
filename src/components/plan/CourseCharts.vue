<script setup lang="ts">
import { computed } from 'vue'
import DailyBarChart from '@/components/DailyBarChart.vue'
import { useMediaQuery } from '@/composables/useMediaQuery'
import type { DailyChange, PaceSummary } from '@/utils/pace'
import CourseLog from './CourseLog.vue'
import { oneDecimal, signed, signedPercent } from './format'

/** Parts done day by day: two bar charts and the full log. */
const props = defineProps<{ days: DailyChange[]; total: number; pace: PaceSummary }>()

const changes = computed(() => props.days.filter((day) => day.parts !== undefined))

// Charts show the most recent days only: 5 on phones, 10 from tablet/laptop width up
const isWide = useMediaQuery('(min-width: 768px)')
const recent = computed(() => changes.value.slice(isWide.value ? -10 : -5))

const partsPoints = computed(() =>
  recent.value.map((day) => ({
    date: day.date,
    value: day.parts,
    detail: `${day.completed} of ${props.total} completed`,
  })),
)
const percentPoints = computed(() =>
  recent.value.map((day) => ({
    date: day.date,
    value: day.percent,
    detail: `${day.completed - (day.parts ?? 0)} → ${day.completed} parts`,
  })),
)
const reference = computed(() =>
  props.pace.remaining
    ? {
        value: props.pace.requiredPerDay,
        label: `Need ${oneDecimal(props.pace.requiredPerDay)} a day`,
      }
    : undefined,
)
</script>

<template>
  <div class="flex flex-col gap-5">
    <p
      v-if="!changes.length"
      class="rounded-2xl bg-canvas px-3 py-6 text-center text-sm text-slate-600"
    >
      Day-by-day charts start once parts are ticked on two different days.
    </p>
    <template v-else>
      <DailyBarChart
        title="Parts completed per day"
        :points="partsPoints"
        :format="signed"
        :reference="reference"
      />
      <DailyBarChart
        title="% increase vs. previous day"
        :points="percentPoints"
        :format="signedPercent"
      />
    </template>
    <CourseLog :days="days" />
  </div>
</template>
