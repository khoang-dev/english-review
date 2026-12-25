<script setup lang="ts">
import { computed } from 'vue'
import AppCard from '@/components/ui/AppCard.vue'
import { lessonMistakes } from '@/data/lessons'
import { formatLongDate } from '@/utils/date'
import { PLAN_LENGTH, planDayNumber } from '@/utils/plan'
import type { Lesson } from '@/types/lesson'

const props = defineProps<{ lesson: Lesson }>()

const dayNumber = computed(() => planDayNumber(props.lesson.date))
const mistakeCount = computed(() => lessonMistakes(props.lesson).length)

function plural(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}
</script>

<template>
  <AppCard>
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="text-sm font-semibold text-slate-600">
          Writing · {{ formatLongDate(lesson.date) }}
          <template v-if="dayNumber"> · Day {{ dayNumber }} of {{ PLAN_LENGTH }}</template>
        </p>
        <h2 class="mt-0.5 text-2xl font-extrabold break-words text-slate-900">
          {{ lesson.title }}
        </h2>
        <p class="mt-1 text-sm text-slate-600">
          {{ plural(lesson.sentences.length, 'sentence') }}, {{ plural(mistakeCount, 'mistake') }}
        </p>
      </div>
      <div
        class="flex shrink-0 flex-col items-center rounded-2xl bg-sun-100 px-3 py-2 text-sun-900"
        :aria-label="`Score ${lesson.score} out of 10`"
        role="img"
      >
        <span class="text-2xl leading-tight font-black">{{ lesson.score }}</span>
        <span class="text-xs font-bold">out of 10</span>
      </div>
    </div>
    <p class="text-base leading-relaxed text-slate-700">{{ lesson.overview }}</p>
  </AppCard>
</template>
