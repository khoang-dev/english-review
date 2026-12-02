<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Component } from 'vue'
import { message } from 'ant-design-vue'
import {
  CalendarOutlined,
  CheckCircleFilled,
  DownOutlined,
  HistoryOutlined,
  ReadOutlined,
  RightOutlined,
} from '@ant-design/icons-vue'
import { lessons } from '@/data/lessons'
import { getVocabExercises, vocabulary } from '@/data/vocabulary'
import { exerciseCount, filterExercises, getExercises, mergeExercises } from '@/data/exercises'
import { nextPart } from '@/data/courses'
import { useProgress } from '@/composables/useProgress'
import { useReviewDays } from '@/composables/useReviewDays'
import { partKey, useCourses } from '@/composables/useCourses'
import { reviewRoute } from '@/router/tabs'
import { addDays, formatShortDate, relativeDayLabel, todayKey } from '@/utils/date'
import { dueDate } from '@/utils/srs'
import type { ExerciseSet } from '@/types/exercise'

/**
 * What to do today, in one place: the spaced-repetition items due, the next daily-review day not
 * reviewed yet, and the next course part.
 */
const emit = defineEmits<{ practice: [title: string, set: ExerciseSet] }>()

const today = todayKey()
const { state: progress } = useProgress()
const { days } = useReviewDays()
const { state: courses, saving, canEdit, setPart } = useCourses()

/* ---------- 1. Spaced repetition ---------- */
const everything = computed(() =>
  mergeExercises([...lessons.map(getExercises), ...vocabulary.map(getVocabExercises)]),
)
function dueBy(day: string) {
  return filterExercises(everything.value, (exercise) => {
    const stat = progress.items[exercise.id]
    const due = stat && dueDate(stat)
    return !!due && due <= day
  })
}
const due = computed(() => dueBy(today))
const dueCount = computed(() => exerciseCount(due.value))
const dueTomorrow = computed(() => exerciseCount(dueBy(addDays(today, 1))) - dueCount.value)

/* ---------- 2. Daily review ---------- */
const pastDays = computed(() => days.value.filter((day) => day.date <= today))
const reviewedCount = computed(() => pastDays.value.filter((d) => d.status === 'done').length)
// Oldest first: work through the backlog in order
const todo = computed(() => pastDays.value.filter((d) => d.status !== 'done'))
const nextDay = computed(() => todo.value[0])
const showBacklog = ref(false)

function dayLabel(date: string) {
  const relative = relativeDayLabel(date)
  return ['Today', 'Yesterday'].includes(relative) ? relative : formatShortDate(date)
}

/* ---------- 3. Course ---------- */
const next = computed(() => nextPart(courses.courses))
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

interface Task {
  key: string
  icon: Component
  iconClass: string
  title: string
  detail: string
  done: boolean
}

const tasks = computed<Task[]>(() => [
  {
    key: 'due',
    icon: HistoryOutlined,
    iconClass: 'bg-amber-50 text-amber-600',
    title: dueCount.value
      ? `Review ${dueCount.value} ${dueCount.value === 1 ? 'item' : 'items'} due`
      : 'Nothing due to review',
    detail: dueCount.value
      ? 'Wrong answers come back tomorrow, right ones later and later.'
      : dueTomorrow.value > 0
        ? `${dueTomorrow.value} due tomorrow.`
        : 'Practised items come back here when they are due.',
    done: !dueCount.value,
  },
  {
    key: 'day',
    icon: CalendarOutlined,
    iconClass: 'bg-indigo-50 text-indigo-600',
    title: nextDay.value
      ? `Daily review · ${dayLabel(nextDay.value.date)}`
      : 'Daily review up to date',
    detail: nextDay.value
      ? `${nextDay.value.practised}/${nextDay.value.total} exercises practised · ${reviewedCount.value} of ${pastDays.value.length} days reviewed`
      : `All ${pastDays.value.length} days reviewed.`,
    done: !nextDay.value,
  },
  {
    key: 'course',
    icon: ReadOutlined,
    iconClass: 'bg-emerald-50 text-emerald-600',
    title: next.value ? 'Next course part' : 'All course parts done',
    detail: next.value?.label ?? '🎉',
    done: !next.value,
  },
])

const doneCount = computed(() => tasks.value.filter((task) => task.done).length)
</script>

<template>
  <section
    class="flex flex-col gap-1 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5"
  >
    <div class="flex items-baseline justify-between gap-2 pb-2">
      <h2 class="text-lg font-bold text-slate-900">Today</h2>
      <span class="text-xs font-medium text-slate-500">{{ doneCount }}/3 done</span>
    </div>

    <ul class="flex flex-col divide-y divide-slate-100">
      <li v-for="task in tasks" :key="task.key" class="flex flex-col gap-3 py-3">
        <div class="flex items-start gap-3">
          <span
            :class="[
              'grid size-10 shrink-0 place-items-center rounded-xl text-lg',
              task.done ? 'bg-emerald-50 text-emerald-500' : task.iconClass,
            ]"
          >
            <CheckCircleFilled v-if="task.done" />
            <component :is="task.icon" v-else />
          </span>
          <div class="min-w-0 flex-1">
            <p :class="['font-semibold', task.done ? 'text-slate-500' : 'text-slate-900']">
              {{ task.title }}
            </p>
            <p class="text-sm break-words text-slate-500">{{ task.detail }}</p>
          </div>
        </div>

        <!-- Actions, full width under the text so they're easy to hit on a phone -->
        <a-button
          v-if="task.key === 'due' && dueCount"
          type="primary"
          size="large"
          block
          @click="emit('practice', 'Review today', due)"
        >
          Start review
        </a-button>

        <template v-if="task.key === 'day' && nextDay">
          <RouterLink
            :to="reviewRoute(nextDay.date === today ? undefined : nextDay.date)"
            :class="[
              'flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 font-semibold transition-colors',
              dueCount
                ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 active:bg-indigo-200'
                : 'bg-indigo-600 text-white hover:bg-indigo-700 active:bg-indigo-800',
            ]"
          >
            Continue with {{ dayLabel(nextDay.date) }} <RightOutlined class="text-xs" />
          </RouterLink>
          <button
            v-if="todo.length > 1"
            type="button"
            class="-mt-1 flex min-h-11 items-center justify-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-700"
            :aria-expanded="showBacklog"
            @click="showBacklog = !showBacklog"
          >
            {{ showBacklog ? 'Hide' : 'Show' }} all {{ todo.length }} days not reviewed
            <DownOutlined :class="['text-xs transition-transform', showBacklog && 'rotate-180']" />
          </button>
          <div v-if="showBacklog" class="flex flex-wrap gap-2">
            <RouterLink
              v-for="day in todo"
              :key="day.date"
              :to="reviewRoute(day.date === today ? undefined : day.date)"
              :class="[
                'flex min-h-11 flex-col items-center justify-center rounded-xl px-3 text-sm font-semibold ring-1 ring-inset',
                day.status === 'started'
                  ? 'bg-amber-50 text-amber-800 ring-amber-200 active:bg-amber-100'
                  : 'bg-white text-slate-700 ring-slate-200 active:bg-slate-100',
              ]"
            >
              {{ dayLabel(day.date) }}
              <span class="text-[11px] font-normal opacity-80">
                {{ day.practised }}/{{ day.total }}
              </span>
            </RouterLink>
          </div>
        </template>

        <template v-if="task.key === 'course' && next">
          <a-button v-if="canEdit" size="large" block :loading="markingNext" @click="markNextDone">
            Mark done
          </a-button>
          <p v-else class="text-xs text-slate-500">
            Enter the sync key (cloud button) to tick parts here.
          </p>
        </template>
      </li>
    </ul>
  </section>
</template>
