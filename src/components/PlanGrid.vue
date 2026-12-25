<script setup lang="ts">
import { computed, ref } from 'vue'
import { CheckOutlined, LeftOutlined, RightOutlined } from '@ant-design/icons-vue'
import { dayOfMonth, formatLongDate, todayKey, weekdayIndex } from '@/utils/date'
import { PLAN_MONTHS } from '@/utils/plan'
import { reviewRoute } from '@/router/tabs'

/** Every day of the Oct–Dec plan as month calendars of tappable cells, coloured by what was done. */
const props = defineProps<{
  lessonDays: Set<string>
  practiceDays: Set<string>
  /** Daily-review days marked as reviewed (tick in the corner). */
  reviewedDays: Set<string>
}>()

type CellState = 'practised' | 'lesson' | 'missed' | 'future'

const today = todayKey()

const cellClass: Record<CellState, string> = {
  practised: 'bg-emerald-200 text-emerald-950 hover:bg-emerald-300 active:bg-emerald-300',
  lesson: 'bg-brand-100 text-brand-800 hover:bg-brand-200 active:bg-brand-200',
  missed: 'bg-slate-100 text-slate-600 hover:bg-slate-200 active:bg-slate-200',
  future: 'text-slate-500',
}
const legendClass: Record<CellState, string> = {
  practised: 'bg-emerald-200',
  lesson: 'bg-brand-100',
  missed: 'bg-slate-100',
  future: 'border border-slate-300',
}
const stateLabel: Record<CellState, string> = {
  practised: 'Practised',
  lesson: 'New writing',
  missed: 'No activity',
  future: 'Coming up',
}

const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

// Monday-first column of a month's first day; static strings so Tailwind detects them
const colStart = [
  'col-start-1',
  'col-start-2',
  'col-start-3',
  'col-start-4',
  'col-start-5',
  'col-start-6',
  'col-start-7',
]

const months = computed(() =>
  PLAN_MONTHS.map((month) => ({
    label: month.label,
    offset: colStart[weekdayIndex(month.days[0]!)],
    cells: month.days.map((day) => {
      const state: CellState =
        day > today
          ? 'future'
          : props.practiceDays.has(day)
            ? 'practised'
            : props.lessonDays.has(day)
              ? 'lesson'
              : 'missed'
      return { day, number: dayOfMonth(day), state, isToday: day === today }
    }),
  })),
)

// One month at a time, starting on the month of today (or the plan's last month after it)
const monthIndex = ref(
  Math.max(0, PLAN_MONTHS.filter((month) => month.days[0]! <= today).length - 1),
)
const month = computed(() => months.value[monthIndex.value]!)

const legend = Object.keys(stateLabel) as CellState[]

/** e.g. 'Today, 3 October 2026: practised, reviewed'. */
function cellLabel(cell: { day: string; state: CellState; isToday: boolean }) {
  const reviewed = props.reviewedDays.has(cell.day) ? ', reviewed' : ''
  return `${cell.isToday ? 'Today, ' : ''}${formatLongDate(cell.day)}: ${stateLabel[cell.state].toLowerCase()}${reviewed}`
}

const arrow =
  'grid size-11 place-items-center rounded-full text-slate-600 transition-colors hover:bg-brand-50 active:bg-brand-100 disabled:opacity-30'
</script>

<template>
  <div class="mx-auto flex w-full max-w-md flex-col gap-4">
    <div class="flex items-center justify-between gap-2">
      <button
        type="button"
        :class="arrow"
        :disabled="monthIndex === 0"
        aria-label="Previous month"
        @click="monthIndex--"
      >
        <LeftOutlined />
      </button>
      <h3 class="font-bold text-slate-900" aria-live="polite">{{ month.label }}</h3>
      <button
        type="button"
        :class="arrow"
        :disabled="monthIndex === months.length - 1"
        aria-label="Next month"
        @click="monthIndex++"
      >
        <RightOutlined />
      </button>
    </div>

    <div class="flex flex-col gap-1">
      <div
        class="grid grid-cols-7 gap-x-0.5 text-center text-xs font-bold text-slate-600 sm:gap-x-1.5"
        aria-hidden="true"
      >
        <span v-for="(weekday, i) in weekdays" :key="i">{{ weekday }}</span>
      </div>
      <ol class="grid grid-cols-7 gap-x-0.5 gap-y-1 text-sm font-bold sm:gap-1.5">
        <li v-for="(cell, i) in month.cells" :key="cell.day" :class="i === 0 && month.offset">
          <span
            v-if="cell.state === 'future'"
            :class="['flex h-11 items-center justify-center font-medium', cellClass.future]"
            :title="cellLabel(cell)"
          >
            {{ cell.number }}
          </span>
          <RouterLink
            v-else
            :to="reviewRoute(cell.isToday ? undefined : cell.day)"
            :class="[
              'relative flex h-11 items-center justify-center rounded-xl transition-colors',
              cellClass[cell.state],
              cell.isToday && 'ring-2 ring-brand-600 ring-inset',
            ]"
            :aria-label="cellLabel(cell)"
            :aria-current="cell.isToday ? 'date' : undefined"
            :title="cellLabel(cell)"
          >
            {{ cell.number }}
            <CheckOutlined
              v-if="reviewedDays.has(cell.day)"
              class="absolute top-1 right-1 text-[10px]"
            />
          </RouterLink>
        </li>
      </ol>
    </div>

    <ul class="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
      <li v-for="state in legend" :key="state" class="flex items-center gap-1.5">
        <span :class="['size-3.5 rounded', legendClass[state]]" /> {{ stateLabel[state] }}
      </li>
      <li class="flex items-center gap-1.5">
        <span class="size-3.5 rounded ring-2 ring-brand-600 ring-inset" /> Today
      </li>
      <li class="flex items-center gap-1.5"><CheckOutlined /> Day reviewed</li>
    </ul>
  </div>
</template>
