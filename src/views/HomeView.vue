<script setup lang="ts">
import { computed, ref } from 'vue'
import { lessons } from '@/data/lessons'
import { getExercises, mergeExercises } from '@/data/exercises'
import { useProgress } from '@/composables/useProgress'
import { todayKey } from '@/utils/date'
import { countStreak, GOAL_FROM } from '@/utils/goal'
import { PLAN_DAYS, planDaysElapsed } from '@/utils/plan'
import AppCard from '@/components/ui/AppCard.vue'
import SegmentedTabs from '@/components/ui/SegmentedTabs.vue'
import PlanHero from '@/components/plan/PlanHero.vue'
import { useSavedChoice } from '@/components/plan/useSavedChoice'
import CourseProgress from '@/components/CourseProgress.vue'
import TodayCard from '@/components/TodayCard.vue'
import KnowledgeSummary from '@/components/KnowledgeSummary.vue'
import PlanGrid from '@/components/PlanGrid.vue'
import PracticeDrawer from '@/components/practice/PracticeDrawer.vue'
import WeekReview from '@/components/plan/WeekReview.vue'
import SessionDrawer from '@/components/practice/SessionDrawer.vue'
import type { Exercise, ExerciseSet } from '@/types/exercise'

/** The Plan page: where you are, what to do today, then course, week, mistakes or calendar. */
const { practiceDays, goalDays, reviewedDays, doneToday } = useProgress()
const reviewedSet = computed(() => new Set(reviewedDays.value.keys()))

const today = todayKey()
const elapsed = planDaysElapsed(today)
const lessonDays = computed(() => new Set(lessons.map((lesson) => lesson.date)))

const activeDays = computed(() => new Set([...lessonDays.value, ...practiceDays.value]))
const activeInRound = computed(
  () => PLAN_DAYS.filter((day) => day <= today && activeDays.value.has(day)).length,
)
/** Days that count for the streak: any activity before the daily goal existed, then the goal. */
const countedDays = computed(
  () => new Set([...[...activeDays.value].filter((day) => day < GOAL_FROM), ...goalDays.value]),
)
const currentStreak = computed(() => countStreak(countedDays.value, today))

const tabs = [
  { value: 'course' as const, label: 'Course' },
  { value: 'week' as const, label: 'Week' },
  { value: 'mistakes' as const, label: 'Mistakes' },
  { value: 'calendar' as const, label: 'Calendar' },
]
const tab = useSavedChoice('plan-tab', ['course', 'week', 'mistakes', 'calendar'], 'course')

const drawer = ref<{ open: boolean; title: string; set: ExerciseSet | null }>({
  open: false,
  title: '',
  set: null,
})

function practice(title: string, set: ExerciseSet) {
  drawer.value = { open: true, title, set }
}

const session = ref<{ open: boolean; title: string; exercises: Exercise[] }>({
  open: false,
  title: '',
  exercises: [],
})

function startSession(title: string, exercises: Exercise[]) {
  session.value = { open: true, title, exercises }
}

const allExercises = computed(() => mergeExercises(lessons.map(getExercises)))
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 px-4 lg:grid-cols-2 lg:items-start lg:gap-6">
    <div class="flex min-w-0 flex-col gap-4">
      <PlanHero
        :elapsed="elapsed"
        :streak="currentStreak.count"
        :rested-yesterday="currentStreak.restedYesterday"
        :active-days="activeInRound"
        :done-today="doneToday"
        :lesson-count="lessons.length"
      />
      <TodayCard @session="startSession(`Today's session`, $event)" />
    </div>

    <div class="flex min-w-0 flex-col gap-4">
      <SegmentedTabs v-model="tab" :options="tabs" label="Plan details" />

      <CourseProgress v-if="tab === 'course'" />

      <WeekReview
        v-else-if="tab === 'week'"
        :counted-days="countedDays"
        @session="startSession('Hardest to remember', $event)"
      />

      <template v-else-if="tab === 'mistakes'">
        <KnowledgeSummary
          :lessons="lessons"
          compact
          @practice="practice('Review weak spots', $event)"
        />
        <a-button size="large" block @click="practice('Practise everything', allExercises)">
          Practise all lessons
        </a-button>
      </template>

      <AppCard v-else title="Calendar" subtitle="Tap a day to review it.">
        <PlanGrid
          :lesson-days="lessonDays"
          :practice-days="practiceDays"
          :reviewed-days="reviewedSet"
        />
      </AppCard>
    </div>

    <SessionDrawer
      v-model:open="session.open"
      :title="session.title"
      :exercises="session.exercises"
    />
    <PracticeDrawer v-model:open="drawer.open" :title="drawer.title" :set="drawer.set" />
  </div>
</template>
