<script setup lang="ts">
import { computed, ref } from 'vue'
import { lessons } from '@/data/lessons'
import { getExercises, mergeExercises } from '@/data/exercises'
import { useProgress } from '@/composables/useProgress'
import { todayKey } from '@/utils/date'
import { PLAN_DAYS, planDaysElapsed, streak } from '@/utils/plan'
import AppCard from '@/components/ui/AppCard.vue'
import SegmentedTabs from '@/components/ui/SegmentedTabs.vue'
import PlanHero from '@/components/plan/PlanHero.vue'
import { useSavedChoice } from '@/components/plan/useSavedChoice'
import CourseProgress from '@/components/CourseProgress.vue'
import TodayCard from '@/components/TodayCard.vue'
import KnowledgeSummary from '@/components/KnowledgeSummary.vue'
import PlanGrid from '@/components/PlanGrid.vue'
import PracticeDrawer from '@/components/practice/PracticeDrawer.vue'
import type { ExerciseSet } from '@/types/exercise'

/** The Plan page: where you are, what to do today, then course, mistakes or calendar. */
const { practiceDays, reviewedDays } = useProgress()
const reviewedSet = computed(() => new Set(reviewedDays.value.keys()))

const today = todayKey()
const elapsed = planDaysElapsed(today)
const lessonDays = computed(() => new Set(lessons.map((lesson) => lesson.date)))

const activeDays = computed(() => new Set([...lessonDays.value, ...practiceDays.value]))
const activeInRound = computed(
  () => PLAN_DAYS.filter((day) => day <= today && activeDays.value.has(day)).length,
)
const currentStreak = computed(() => streak(activeDays.value, today))

const tabs = [
  { value: 'course' as const, label: 'Course' },
  { value: 'mistakes' as const, label: 'Mistakes' },
  { value: 'calendar' as const, label: 'Calendar' },
]
const tab = useSavedChoice('plan-tab', ['course', 'mistakes', 'calendar'], 'course')

const drawer = ref<{ open: boolean; title: string; set: ExerciseSet | null }>({
  open: false,
  title: '',
  set: null,
})

function practice(title: string, set: ExerciseSet) {
  drawer.value = { open: true, title, set }
}

const allExercises = computed(() => mergeExercises(lessons.map(getExercises)))
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 px-4 lg:grid-cols-2 lg:items-start lg:gap-6">
    <div class="flex min-w-0 flex-col gap-4">
      <PlanHero
        :elapsed="elapsed"
        :streak="currentStreak"
        :active-days="activeInRound"
        :active-today="activeDays.has(today)"
        :lesson-count="lessons.length"
      />
      <TodayCard @practice="practice" />
    </div>

    <div class="flex min-w-0 flex-col gap-4">
      <SegmentedTabs v-model="tab" :options="tabs" label="Plan details" />

      <CourseProgress v-if="tab === 'course'" />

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

    <PracticeDrawer v-model:open="drawer.open" :title="drawer.title" :set="drawer.set" />
  </div>
</template>
