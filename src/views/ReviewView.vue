<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { reviewRoute } from '@/router/tabs'
import { lessons, getLessonsByDate } from '@/data/lessons'
import { vocabulary, getVocabularyByDate } from '@/data/vocabulary'
import { addDays, diffDays, formatShortDate, todayKey } from '@/utils/date'
import DateStrip from '@/components/DateStrip.vue'
import DayCarousel from '@/components/DayCarousel.vue'
import DayEmpty from '@/components/DayEmpty.vue'
import ReviewDayFooter from '@/components/ReviewDayFooter.vue'
import ReviewDayStatus from '@/components/ReviewDayStatus.vue'
import { useReviewDays } from '@/composables/useReviewDays'
import LessonReview from '@/components/LessonReview.vue'
import VocabularyReview from '@/components/VocabularyReview.vue'
import PracticeDrawer from '@/components/practice/PracticeDrawer.vue'
import type { ExerciseSet, PracticeTab } from '@/types/exercise'

// Always show at least a month of days in the strip
const MIN_DAYS = 30

const route = useRoute()
const router = useRouter()

const today = todayKey()
const { byDate: reviewInfo } = useReviewDays()
const reviewStatuses = computed(
  () => new Map([...reviewInfo.value].map(([date, info]) => [date, info.status])),
)
const reviewDays = computed(
  () => new Set([...lessons.map((lesson) => lesson.date), ...vocabulary.map((day) => day.date)]),
)

// Every day from the newest (today, or a later lesson) back to the oldest lesson — newest first
const days = computed(() => {
  const dates = [...reviewDays.value, today].sort()
  const newest = dates.at(-1) ?? today
  const count = Math.max(MIN_DAYS, diffDays(newest, dates[0] ?? today) + 1)
  return Array.from({ length: count }, (_, i) => addDays(newest, -i))
})

const activeDay = computed<string>({
  get: () => {
    const date = route.query.date
    return typeof date === 'string' && days.value.includes(date) ? date : today
  },
  set: (day) => {
    router.replace(reviewRoute(day === today ? undefined : day))
  },
})

const dayNote = computed(() => {
  const info = reviewInfo.value.get(activeDay.value)
  return info ? `${info.practised} of ${info.total} practised` : 'Nothing to review'
})

const activeIndex = computed<number>({
  get: () => days.value.indexOf(activeDay.value),
  set: (i) => (activeDay.value = days.value[i] ?? today),
})

/** Closest day with a review to `day` (searching older days first). */
function nearestReview(day: string): string | null {
  const i = days.value.indexOf(day)
  const older = days.value.slice(i + 1).find((d) => reviewDays.value.has(d))
  return (
    older ??
    days.value
      .slice(0, i)
      .reverse()
      .find((d) => reviewDays.value.has(d)) ??
    null
  )
}

// Bring the top of the new day into view when switching from far down the page
const stickyBar = ref<HTMLElement>()
const carouselTop = ref<HTMLElement>()
function scrollToDayTop() {
  if (!carouselTop.value || !stickyBar.value) return
  const top = carouselTop.value.getBoundingClientRect().top
  const offset = 56 + stickyBar.value.offsetHeight + 8
  if (top < offset) window.scrollTo({ top: window.scrollY + top - offset, behavior: 'smooth' })
}

function changeDay(day: string) {
  activeDay.value = day
  scrollToDayTop()
}

function onKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  if (drawer.value.open || target?.closest('input, textarea, [contenteditable]')) return
  if (event.key === 'ArrowLeft' && activeIndex.value > 0) activeIndex.value--
  if (event.key === 'ArrowRight' && activeIndex.value < days.value.length - 1) activeIndex.value++
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

const drawer = ref<{
  open: boolean
  title: string
  set: ExerciseSet | null
  tab?: PracticeTab
}>({ open: false, title: '', set: null })

function practice(date: string, set: ExerciseSet, tab?: PracticeTab, kind = 'Practice') {
  drawer.value = { open: true, title: `${kind} · ${formatShortDate(date)}`, set, tab }
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-3xl flex-col gap-4">
    <div
      ref="stickyBar"
      class="sticky top-14 z-20 -mt-4 bg-canvas/90 pt-1 pb-2 backdrop-blur-md md:-mt-6 md:pt-3"
    >
      <DateStrip
        :model-value="activeDay"
        :days="days"
        :review-days="reviewDays"
        :statuses="reviewStatuses"
        :note="dayNote"
        @update:model-value="changeDay"
      >
        <template #status>
          <ReviewDayStatus v-if="reviewInfo.get(activeDay)" :info="reviewInfo.get(activeDay)!" />
        </template>
      </DateStrip>
    </div>

    <div ref="carouselTop">
      <DayCarousel v-model="activeIndex" :items="days">
        <template #default="{ item: day }">
          <div class="flex flex-col gap-6">
            <LessonReview
              v-for="lesson in getLessonsByDate(day)"
              :key="lesson.id"
              :lesson="lesson"
              @practice="(set, tab) => practice(lesson.date, set, tab)"
            />
            <VocabularyReview
              v-if="getVocabularyByDate(day)"
              :day="getVocabularyByDate(day)!"
              @practice="(set, tab) => practice(day, set, tab, 'Vocabulary')"
            />
            <ReviewDayFooter
              v-if="reviewInfo.get(day)"
              :info="reviewInfo.get(day)!"
              @practice="(set, tab) => practice(day, set, tab, 'Left to do')"
            />
            <DayEmpty
              v-if="!reviewDays.has(day)"
              :day="day"
              :nearest="nearestReview(day)"
              @go="changeDay"
            />
          </div>
        </template>
      </DayCarousel>
    </div>

    <p class="px-4 text-center text-sm text-slate-600">
      <span class="md:hidden">Swipe left for older days</span>
      <span class="hidden md:inline">Use ← → keys or swipe to move between days</span>
    </p>

    <PracticeDrawer
      v-model:open="drawer.open"
      :title="drawer.title"
      :set="drawer.set"
      :initial-tab="drawer.tab"
    />
  </div>
</template>
