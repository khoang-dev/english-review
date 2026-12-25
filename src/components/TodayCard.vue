<script setup lang="ts">
import { computed } from 'vue'
import { message } from 'ant-design-vue'
import { lessons } from '@/data/lessons'
import { getVocabExercises, vocabulary } from '@/data/vocabulary'
import { exerciseCount, filterExercises, getExercises, mergeExercises } from '@/data/exercises'
import { nextPart } from '@/data/courses'
import { useProgress } from '@/composables/useProgress'
import { useReviewDays } from '@/composables/useReviewDays'
import { partKey, useCourses } from '@/composables/useCourses'
import { addDays, todayKey } from '@/utils/date'
import { dueDate } from '@/utils/srs'
import AppCard from '@/components/ui/AppCard.vue'
import ReviewBacklog from '@/components/plan/ReviewBacklog.vue'
import TodayTask from '@/components/plan/TodayTask.vue'
import { dayLabel, dayRoute } from '@/components/plan/dayLabel'
import type { ExerciseSet } from '@/types/exercise'

/**
 * What to do today, in one place: the spaced-repetition items due, the next daily-review day not
 * reviewed yet, and the next course part. The first step not done yet is the current one and
 * gets the only primary button.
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

/* ---------- The checklist ---------- */
type StepKey = 'due' | 'day' | 'course'

const steps = computed(() => {
  const list: { key: StepKey; title: string; detail: string; done: boolean }[] = [
    {
      key: 'due',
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
      title: nextDay.value
        ? `Daily review: ${dayLabel(nextDay.value.date)}`
        : 'Daily review up to date',
      detail: nextDay.value
        ? `${nextDay.value.practised} of ${nextDay.value.total} exercises practised. ${reviewedCount.value} of ${pastDays.value.length} days reviewed.`
        : `All ${pastDays.value.length} days reviewed.`,
      done: !nextDay.value,
    },
    {
      key: 'course',
      title: next.value ? 'Next course part' : 'All course parts done',
      detail: next.value?.label ?? 'You finished the whole course. Well done!',
      done: !next.value,
    },
  ]
  const current = list.find((step) => !step.done)
  return list.map((step) => ({
    ...step,
    state: step.done
      ? ('done' as const)
      : step === current
        ? ('current' as const)
        : ('later' as const),
  }))
})

const doneCount = computed(() => steps.value.filter((step) => step.done).length)
</script>

<template>
  <AppCard title="Today">
    <template #action>
      <span class="text-sm font-bold text-slate-600">{{ doneCount }} of 3 done</span>
    </template>

    <ol class="-mx-1 flex flex-col gap-1 sm:-mx-2">
      <TodayTask
        v-for="(step, i) in steps"
        :key="step.key"
        :step="i + 1"
        :title="step.title"
        :detail="step.detail"
        :state="step.state"
      >
        <template v-if="!step.done && (step.key !== 'course' || canEdit)" #action>
          <a-button
            v-if="step.key === 'due'"
            type="primary"
            size="large"
            block
            @click="emit('practice', 'Review today', due)"
          >
            Start review
          </a-button>
          <RouterLink
            v-else-if="step.key === 'day' && nextDay"
            :to="dayRoute(nextDay.date)"
            :class="[
              'flex h-12 items-center justify-center rounded-xl px-4 transition-colors',
              step.state === 'current'
                ? 'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800'
                : 'border border-slate-300 bg-white text-slate-800 hover:border-brand-500 hover:text-brand-600 active:bg-brand-50',
            ]"
          >
            {{ step.state === 'current' ? `Review ${dayLabel(nextDay.date)}` : 'Open' }}
          </RouterLink>
          <a-button
            v-else
            :type="step.state === 'current' ? 'primary' : 'default'"
            size="large"
            block
            :loading="markingNext"
            @click="markNextDone"
          >
            Mark done
          </a-button>
        </template>

        <ReviewBacklog v-if="step.key === 'day' && todo.length > 1" :days="todo" />
        <p v-if="step.key === 'course' && next && !canEdit" class="ps-12 text-sm text-slate-600">
          Enter the sync key (cloud button) to tick parts here.
        </p>
      </TodayTask>
    </ol>
  </AppCard>
</template>
