<script setup lang="ts">
import { computed, ref } from 'vue'
import { CalendarOutlined, FireFilled, ReadOutlined } from '@ant-design/icons-vue'
import { lessons } from '@/data/lessons'
import { getExercises, mergeExercises } from '@/data/exercises'
import { useProgress } from '@/composables/useProgress'
import { formatShortDate, todayKey } from '@/utils/date'
import { PLAN_DAYS, PLAN_END, PLAN_LENGTH, PLAN_START, planDaysElapsed, streak } from '@/utils/plan'
import CourseProgress from '@/components/CourseProgress.vue'
import TodayCard from '@/components/TodayCard.vue'
import KnowledgeSummary from '@/components/KnowledgeSummary.vue'
import PlanGrid from '@/components/PlanGrid.vue'
import PracticeDrawer from '@/components/practice/PracticeDrawer.vue'
import type { ExerciseSet } from '@/types/exercise'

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
// Width is a runtime percentage (see :style below)
const roundPercent = Math.round((elapsed / PLAN_LENGTH) * 100)

const stats = computed(() => [
  { label: 'Day streak', value: currentStreak.value, icon: FireFilled },
  {
    label: 'Active days',
    value: `${activeInRound.value}/${elapsed}`,
    icon: CalendarOutlined,
  },
  { label: 'Lessons', value: lessons.length, icon: ReadOutlined },
])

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
  <div
    class="flex flex-col gap-4 px-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start lg:gap-6"
  >
    <div class="flex flex-col gap-4">
      <!-- Plan hero: where you are in the Oct–Dec round -->
      <section
        class="flex flex-col gap-3 rounded-3xl bg-linear-to-br from-indigo-600 to-violet-600 p-4 text-white shadow-lg shadow-indigo-600/20 sm:p-5"
      >
        <div class="flex items-baseline justify-between gap-3">
          <h1 class="text-2xl font-bold tracking-tight">
            Day {{ elapsed }} <span class="text-indigo-200">of {{ PLAN_LENGTH }}</span>
          </h1>
          <span class="text-sm text-indigo-100">
            {{ formatShortDate(PLAN_START) }} – {{ formatShortDate(PLAN_END) }}
          </span>
        </div>

        <!-- Width is a runtime percentage → dynamic :style is the documented exception -->
        <div class="flex items-center gap-3">
          <div class="h-2 flex-1 overflow-hidden rounded-full bg-white/20">
            <div class="h-full rounded-full bg-white" :style="{ width: `${roundPercent}%` }" />
          </div>
          <span class="text-sm font-semibold">{{ roundPercent }}%</span>
        </div>

        <dl class="grid grid-cols-3 gap-2">
          <div
            v-for="stat in stats"
            :key="stat.label"
            class="rounded-2xl bg-white/12 px-3 py-2 ring-1 ring-white/15"
          >
            <dt class="flex items-center gap-1 text-xs text-indigo-100">
              <component :is="stat.icon" class="text-[11px]" /> {{ stat.label }}
            </dt>
            <dd class="text-lg font-bold">{{ stat.value }}</dd>
          </div>
        </dl>
      </section>

      <TodayCard @practice="practice" />

      <CourseProgress />

      <!-- Oct–Dec calendar, one month at a time -->
      <section
        class="flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5"
      >
        <h2 class="text-lg font-bold text-slate-900">Your plan</h2>
        <PlanGrid
          :lesson-days="lessonDays"
          :practice-days="practiceDays"
          :reviewed-days="reviewedSet"
        />
      </section>
    </div>

    <div class="flex flex-col gap-4">
      <KnowledgeSummary
        :lessons="lessons"
        compact
        @practice="practice('Review weak spots', $event)"
      />
      <a-button size="large" block @click="practice('Practise everything', allExercises)">
        Practise all lessons
      </a-button>
    </div>

    <PracticeDrawer v-model:open="drawer.open" :title="drawer.title" :set="drawer.set" />
  </div>
</template>
