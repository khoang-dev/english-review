<script setup lang="ts">
import { computed } from 'vue'
import { CheckOutlined } from '@ant-design/icons-vue'
import { categories } from '@/data/lessons'
import { overallProgress } from '@/data/courses'
import { useCourses } from '@/composables/useCourses'
import { useProgress } from '@/composables/useProgress'
import { modes } from '@/components/practice/modes'
import { useSessionPlan } from '@/components/practice/useSessionPlan'
import { describeExercise } from '@/components/review/describeExercise'
import AppCard from '@/components/ui/AppCard.vue'
import ProgressBar from '@/components/ui/ProgressBar.vue'
import StatTile from '@/components/ui/StatTile.vue'
import { addDays, formatLongDate, formatShortDate, todayKey, weekdayShort } from '@/utils/date'
import { DAILY_GOAL } from '@/utils/goal'
import { dailyChanges, withToday } from '@/utils/pace'
import { interleave } from '@/utils/session'
import { mostForgotten, weekOf, wrongByType } from '@/utils/week'
import type { WrongType } from '@/utils/week'
import type { Exercise, ExerciseKind } from '@/types/exercise'

/** The week at a glance next to the last one, then what you miss most and a session of just that. */
const props = defineProps<{
  /** Days that reached the daily goal. */
  countedDays: Set<string>
}>()
const emit = defineEmits<{ session: [exercises: Exercise[]] }>()

const { state: progress } = useProgress()
const { state: courses } = useCourses()
const { all } = useSessionPlan()

const today = todayKey()
const thisWeek = weekOf(today)
const lastWeek = weekOf(addDays(today, -7))

const goalDays = (week: string[]) => week.filter((day) => props.countedDays.has(day)).length

const partsPerDay = computed(() => {
  const completed = overallProgress(courses.courses).done
  const changes = dailyChanges(withToday(courses.snapshots, { date: today, completed }), today)
  return new Map(changes.map((change) => [change.date, change.parts ?? 0]))
})
const parts = (week: string[]) =>
  week.reduce((sum, day) => sum + (partsPerDay.value.get(day) ?? 0), 0)

const stats = computed(() => [
  {
    label: `days with ${DAILY_GOAL}+ exercises (last week ${goalDays(lastWeek)})`,
    value: `${goalDays(thisWeek)} of 7`,
  },
  { label: `course parts done (last week ${parts(lastWeek)})`, value: parts(thisWeek) },
])

const exercises = computed(() => all.value.map(({ exercise }) => exercise))
const types = computed(() => wrongByType(exercises.value, progress.items).slice(0, 4))
const forgotten = computed(() => mostForgotten(exercises.value, progress.items))

const typeLabel = (type: WrongType['type']) =>
  type === 'vocabulary' ? 'Vocabulary' : categories[type].label

const modeOf: Record<ExerciseKind, (typeof modes)[number]['tab']> = {
  flashcard: 'flashcards',
  quiz: 'quiz',
  blank: 'blanks',
  rewrite: 'rewrite',
  dictation: 'dictation',
  speaking: 'speaking',
}
const kindLabel = (kind: ExerciseKind) => modes.find(({ tab }) => tab === modeOf[kind])?.label

function practise() {
  emit('session', interleave(forgotten.value.map(({ exercise }) => exercise)))
}
</script>

<template>
  <AppCard
    title="This week"
    :subtitle="`${formatShortDate(thisWeek[0]!)} to ${formatShortDate(thisWeek[6]!)}`"
  >
    <ol class="grid grid-cols-7 gap-1 text-center">
      <li v-for="day in thisWeek" :key="day" class="flex flex-col items-center gap-1">
        <span
          :class="['text-xs font-bold', day === today ? 'text-brand-700' : 'text-slate-600']"
          aria-hidden="true"
        >
          {{ weekdayShort(day) }}
        </span>
        <span
          role="img"
          :aria-label="`${formatLongDate(day)}: ${countedDays.has(day) ? 'goal reached' : day > today ? 'coming up' : 'goal not reached'}`"
          :class="[
            'grid size-9 place-items-center rounded-full',
            countedDays.has(day)
              ? 'bg-emerald-200 text-emerald-950'
              : day > today
                ? 'border border-slate-300'
                : 'bg-slate-100',
            day === today && 'ring-2 ring-brand-600',
          ]"
        >
          <CheckOutlined v-if="countedDays.has(day)" />
        </span>
      </li>
    </ol>
    <div class="grid grid-cols-2 gap-2">
      <StatTile v-for="stat in stats" :key="stat.label" :label="stat.label" :value="stat.value" />
    </div>
  </AppCard>

  <AppCard title="What you miss most" subtitle="From all your answers so far.">
    <p v-if="!types.length && !forgotten.length" class="text-base text-slate-600">
      No wrong answers yet. They show up here once you practise.
    </p>

    <ul v-if="types.length" class="flex flex-col gap-3">
      <li v-for="row in types" :key="row.type" class="flex flex-col gap-1.5">
        <div class="flex items-baseline justify-between gap-2 text-sm">
          <span class="font-bold text-slate-800">{{ typeLabel(row.type) }}</span>
          <span class="text-slate-600 tabular-nums">
            {{ row.wrong }} of {{ row.tries }} answers wrong
          </span>
        </div>
        <ProgressBar
          :percent="(row.wrong / row.tries) * 100"
          :label="`${typeLabel(row.type)}: share of wrong answers`"
          tone="danger"
          size="sm"
        />
      </li>
    </ul>

    <template v-if="forgotten.length">
      <h3 class="font-bold text-slate-900">Hardest to remember</h3>
      <ul class="-mt-2 flex flex-col gap-2">
        <li
          v-for="{ exercise, wrong, tries } in forgotten"
          :key="exercise.id"
          class="flex flex-col gap-0.5 rounded-2xl bg-canvas px-3 py-2.5"
        >
          <span class="text-sm font-semibold break-words text-slate-900">
            {{ describeExercise(exercise).title }}
          </span>
          <span class="text-sm break-words text-slate-600">
            <template v-if="exercise.kind === 'quiz' && describeExercise(exercise).detail">
              {{ describeExercise(exercise).detail }}.
            </template>
            {{ kindLabel(exercise.kind) }}, wrong {{ wrong }} of {{ tries }}
            {{ tries === 1 ? 'time' : 'times' }}
          </span>
        </li>
      </ul>
      <a-button type="primary" ghost size="large" block @click="practise">
        {{ forgotten.length === 1 ? 'Practise this one' : `Practise these ${forgotten.length}` }}
      </a-button>
    </template>
  </AppCard>
</template>
