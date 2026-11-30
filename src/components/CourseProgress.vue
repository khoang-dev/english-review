<script setup lang="ts">
import { computed, ref } from 'vue'
import { message } from 'ant-design-vue'
import {
  CheckCircleFilled,
  CheckOutlined,
  EditOutlined,
  ExclamationCircleFilled,
  ReadOutlined,
  RiseOutlined,
  WarningFilled,
} from '@ant-design/icons-vue'
import { courseProgress, nextPart, overallProgress, partsToRedo } from '@/data/courses'
import { partKey, useCourses } from '@/composables/useCourses'
import { formatLongDate, formatShortDate, todayKey } from '@/utils/date'
import { dailyChanges, fillGaps, paceSummary, withToday } from '@/utils/pace'
import { PLAN_END } from '@/utils/plan'
import DailyBarChart from '@/components/DailyBarChart.vue'
import CoursePartsDrawer from '@/components/CoursePartsDrawer.vue'
import PartDetailModal from '@/components/PartDetailModal.vue'
import type { PartId } from '@/types/course'
import { useMediaQuery } from '@/composables/useMediaQuery'

/** Completed course parts out of all parts across ROOT, TRUNK and BULK, with pace to the deadline. */
const today = todayKey()
const { state, saving, canEdit, setPart } = useCourses()
const overall = computed(() => overallProgress(state.courses))
const next = computed(() => nextPart(state.courses))
const rows = computed(() =>
  state.courses.map((course) => ({ name: course.name, ...courseProgress(course) })),
)
const editing = ref(false)
const toRedo = computed(() => partsToRedo(state.courses))
const detailOpen = ref(false)
const detail = ref<PartId | null>(null)
function openPart(id: PartId) {
  detail.value = { course: id.course, week: id.week, section: id.section, part: id.part }
  detailOpen.value = true
}
const markingNext = computed(() => !!next.value && saving.value.has(partKey(next.value)))

async function markNextDone() {
  const part = next.value
  if (!part) return
  try {
    await setPart({ ...part, completed: true })
    message.success(`${part.label} done`)
  } catch {
    message.error('Could not save — check your connection and sync key')
  }
}

const one = (n: number) => (Math.round(n * 10) / 10).toString()

// The log plus today's live count; days missing from the log reuse the previous day
const series = computed(() =>
  fillGaps(withToday(state.snapshots, { date: today, completed: overall.value.done }), today),
)
const pace = computed(() => paceSummary(series.value, overall.value.total, PLAN_END, today))
const days = computed(() => dailyChanges(series.value, today))
const changes = computed(() => days.value.filter((day) => day.parts !== undefined))

// Charts show the most recent days only: 5 on phones, 10 from tablet/laptop width up
const isWide = useMediaQuery('(min-width: 768px)')
const recent = computed(() => changes.value.slice(isWide.value ? -10 : -5))

const partsPoints = computed(() =>
  recent.value.map((day) => ({
    date: day.date,
    value: day.parts,
    detail: `${day.completed} of ${overall.value.total} completed`,
  })),
)
const percentPoints = computed(() =>
  recent.value.map((day) => ({
    date: day.date,
    value: day.percent,
    detail: `${day.completed - (day.parts ?? 0)} → ${day.completed} parts`,
  })),
)
const formatParts = (n: number) => `${n > 0 ? '+' : ''}${one(n)}`
const formatPercent = (n: number) => `${n > 0 ? '+' : ''}${one(n)}%`

type Mode = 'current' | 'chart'
const modes: { value: Mode; label: string }[] = [
  { value: 'current', label: 'Current' },
  { value: 'chart', label: 'Chart' },
]
const mode = ref<Mode>(readMode())

function readMode(): Mode {
  try {
    return localStorage.getItem('course-progress-mode') === 'chart' ? 'chart' : 'current'
  } catch {
    return 'current'
  }
}
function setMode(value: Mode) {
  mode.value = value
  try {
    localStorage.setItem('course-progress-mode', value)
  } catch {
    // Storage unavailable: the choice just isn't remembered
  }
}

const statusView = computed(() => {
  const p = pace.value
  const behind = Math.round(-p.gap)
  if (p.status === 'done')
    return { tone: 'good', icon: CheckCircleFilled, title: 'All parts completed 🎉', detail: '' }
  if (p.willMiss)
    return {
      tone: 'critical',
      icon: WarningFilled,
      title: 'At risk of missing the deadline',
      detail: p.projectedFinish
        ? `At your last-7-days pace (${one(p.recentPerDay ?? 0)}/day) you'd finish on ${formatLongDate(p.projectedFinish)}. Do ${one(p.requiredPerDay)} parts/day to finish by ${formatShortDate(PLAN_END)}.`
        : `No parts completed recently. Do ${one(p.requiredPerDay)} parts/day to finish by ${formatShortDate(PLAN_END)}.`,
    }
  if (p.status === 'behind')
    return {
      tone: 'warning',
      icon: ExclamationCircleFilled,
      title: `Behind target by ${behind} ${behind === 1 ? 'part' : 'parts'}`,
      detail: `Catch up with ${one(p.requiredPerDay)} parts/day until ${formatShortDate(PLAN_END)}.`,
    }
  return {
    tone: 'good',
    icon: p.status === 'ahead' ? RiseOutlined : CheckCircleFilled,
    title:
      p.status === 'ahead'
        ? `Ahead of target by ${Math.round(p.gap)} parts`
        : 'On track for the deadline',
    detail: `Keep ${one(p.requiredPerDay)} parts/day to finish by ${formatShortDate(PLAN_END)}.`,
  }
})

const toneClass: Record<string, string> = {
  good: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-900 ring-amber-200',
  critical: 'bg-red-50 text-red-800 ring-red-200',
}

const paceStats = computed(() => [
  { label: 'Parts / day', value: pace.value.remaining ? one(pace.value.requiredPerDay) : '0' },
  { label: 'Remaining', value: pace.value.remaining },
  { label: 'Days left', value: pace.value.daysLeft },
])
</script>

<template>
  <section
    class="flex flex-col gap-4 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5"
  >
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="text-xs font-semibold tracking-wider text-slate-500 uppercase">Course progress</p>
        <h2 class="mt-1 text-2xl font-bold text-slate-900">
          {{ overall.done }} <span class="text-slate-400">of {{ overall.total }} parts</span>
        </h2>
      </div>
      <span
        class="grid size-12 shrink-0 place-items-center rounded-2xl bg-indigo-50 text-xl text-indigo-600"
      >
        <ReadOutlined />
      </span>
    </div>

    <!-- Width is a runtime percentage → dynamic :style is the documented exception -->
    <div class="flex items-center gap-3">
      <div class="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
        <div class="h-full rounded-full bg-indigo-600" :style="{ width: `${overall.percent}%` }" />
      </div>
      <span class="text-sm font-semibold text-indigo-600">{{ overall.percent }}%</span>
    </div>

    <!-- Pace needed to finish everything by the deadline -->
    <div class="grid grid-cols-3 gap-2">
      <div v-for="stat in paceStats" :key="stat.label" class="rounded-2xl bg-slate-50 px-3 py-2.5">
        <span class="block text-xs text-slate-500">{{ stat.label }}</span>
        <span class="block text-xl font-bold text-slate-900">{{ stat.value }}</span>
      </div>
    </div>

    <div
      :class="['flex gap-2.5 rounded-2xl px-3 py-2.5 text-sm ring-1', toneClass[statusView.tone]]"
    >
      <component :is="statusView.icon" class="mt-0.5 shrink-0" />
      <div class="min-w-0">
        <span class="font-semibold">{{ statusView.title }}</span>
        <span v-if="statusView.detail" class="block">{{ statusView.detail }}</span>
      </div>
    </div>

    <div class="flex rounded-2xl bg-slate-100 p-1" role="group" aria-label="Display mode">
      <button
        v-for="item in modes"
        :key="item.value"
        type="button"
        :aria-pressed="mode === item.value"
        :class="[
          'min-h-10 flex-1 rounded-xl text-sm font-semibold transition-colors',
          mode === item.value
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-500 hover:text-slate-700 active:bg-slate-200',
        ]"
        @click="setMode(item.value)"
      >
        {{ item.label }}
      </button>
    </div>

    <template v-if="mode === 'current'">
      <ul class="flex flex-col gap-3">
        <li v-for="row in rows" :key="row.name" class="flex flex-col gap-1">
          <div class="flex items-baseline justify-between gap-2 text-sm">
            <span class="font-semibold text-slate-800">{{ row.name }}</span>
            <span class="text-xs text-slate-500">{{ row.done }}/{{ row.total }}</span>
          </div>
          <div class="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div class="h-full rounded-full bg-emerald-500" :style="{ width: `${row.percent}%` }" />
          </div>
        </li>
      </ul>

      <div class="flex flex-col gap-2 rounded-2xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
        <p class="min-w-0 break-words">
          <template v-if="next">
            Next up: <span class="font-semibold text-slate-800">{{ next.label }}</span>
          </template>
          <template v-else>All courses completed 🎉</template>
        </p>
        <div v-if="canEdit" class="flex flex-wrap gap-2">
          <a-button
            v-if="next"
            type="primary"
            size="large"
            :loading="markingNext"
            @click="markNextDone"
          >
            <template #icon><CheckOutlined /></template>
            Mark done
          </a-button>
          <a-button size="large" @click="editing = true">
            <template #icon><EditOutlined /></template>
            Edit parts
          </a-button>
        </div>
        <p v-else class="text-xs text-slate-500">
          Enter the sync key (cloud button) to tick parts here.
        </p>
      </div>

      <div v-if="toRedo.length" class="flex flex-col gap-2">
        <p class="text-xs font-semibold tracking-wider text-amber-700 uppercase">
          To redo ({{ toRedo.length }})
        </p>
        <ul class="flex flex-col gap-1.5">
          <li v-for="item in toRedo" :key="item.label">
            <button
              type="button"
              class="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl bg-amber-50 px-3 py-2 text-left text-sm ring-1 ring-amber-200 active:bg-amber-100"
              @click="openPart(item)"
            >
              <span class="min-w-0 break-words text-slate-800">{{ item.label }}</span>
              <span class="shrink-0 text-xs font-semibold text-amber-800">
                {{
                  [item.data.score, item.data.confidence && `${item.data.confidence}/5`]
                    .filter(Boolean)
                    .join(' · ')
                }}
              </span>
            </button>
          </li>
        </ul>
      </div>

      <CoursePartsDrawer v-model:open="editing" />
      <PartDetailModal :id="detail" v-model:open="detailOpen" />
    </template>

    <div v-else class="flex flex-col gap-5">
      <div
        v-if="!changes.length"
        class="rounded-2xl bg-slate-50 px-3 py-6 text-center text-sm text-slate-500"
      >
        Day-by-day charts start once parts are ticked on two different days.
      </div>
      <template v-else>
        <DailyBarChart
          title="Parts completed per day"
          :points="partsPoints"
          :format="formatParts"
          :reference="
            pace.remaining
              ? { value: pace.requiredPerDay, label: `Need ${one(pace.requiredPerDay)}/day` }
              : undefined
          "
        />
        <DailyBarChart
          title="% increase vs. previous day"
          :points="percentPoints"
          :format="formatPercent"
        />
      </template>

      <details class="rounded-2xl bg-slate-50 px-3 py-2 text-sm">
        <summary class="flex min-h-9 cursor-pointer items-center font-semibold text-slate-700">
          Daily log ({{ days.length }} {{ days.length === 1 ? 'day' : 'days' }})
        </summary>
        <table class="mt-1 w-full text-left text-xs">
          <thead class="text-slate-500">
            <tr>
              <th class="py-1 font-medium">Date</th>
              <th class="py-1 text-right font-medium">Completed</th>
              <th class="py-1 text-right font-medium">Parts</th>
              <th class="py-1 text-right font-medium">Increase</th>
            </tr>
          </thead>
          <tbody class="text-slate-700">
            <tr
              v-for="day in [...days].reverse()"
              :key="day.date"
              class="border-t border-slate-200"
            >
              <td class="py-1.5">{{ formatShortDate(day.date) }}</td>
              <td class="py-1.5 text-right font-semibold">{{ day.completed }}</td>
              <td class="py-1.5 text-right">
                {{ day.parts === undefined ? '—' : formatParts(day.parts) }}
              </td>
              <td class="py-1.5 text-right">
                {{ day.percent === undefined ? '—' : formatPercent(day.percent) }}
              </td>
            </tr>
          </tbody>
        </table>
      </details>
    </div>
  </section>
</template>
