<script setup lang="ts">
import { computed } from 'vue'
import { HistoryOutlined, ThunderboltFilled } from '@ant-design/icons-vue'
import { lessons } from '@/data/lessons'
import { getVocabExercises, vocabulary } from '@/data/vocabulary'
import { exerciseCount, filterExercises, getExercises, mergeExercises } from '@/data/exercises'
import { useProgress } from '@/composables/useProgress'
import { addDays, todayKey } from '@/utils/date'
import { dueDate } from '@/utils/srs'
import type { ExerciseSet } from '@/types/exercise'

/**
 * Today's spaced-repetition queue: every practised exercise (lessons and vocabulary) whose next
 * review day has come (src/utils/srs.ts).
 */
const emit = defineEmits<{ practice: [set: ExerciseSet] }>()

const { state } = useProgress()
const today = todayKey()

const everything = computed(() =>
  mergeExercises([...lessons.map(getExercises), ...vocabulary.map(getVocabExercises)]),
)

function dueBy(day: string) {
  return filterExercises(everything.value, (exercise) => {
    const stat = state.items[exercise.id]
    const due = stat && dueDate(stat)
    return !!due && due <= day
  })
}

const dueToday = computed(() => dueBy(today))
const count = computed(() => exerciseCount(dueToday.value))
const tomorrow = computed(() => exerciseCount(dueBy(addDays(today, 1))) - count.value)

const parts = computed(() =>
  [
    { n: dueToday.value.flashcards.length, one: 'card', many: 'cards' },
    { n: dueToday.value.quiz.length, one: 'quiz', many: 'quiz' },
    { n: dueToday.value.blanks.length, one: 'blank', many: 'blanks' },
    { n: dueToday.value.rewrite.length, one: 'rewrite', many: 'rewrites' },
    { n: dueToday.value.dictation.length, one: 'dictation', many: 'dictations' },
  ]
    .filter((part) => part.n)
    .map((part) => `${part.n} ${part.n === 1 ? part.one : part.many}`)
    .join(' · '),
)
</script>

<template>
  <section
    class="flex flex-col gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5"
  >
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="text-xs font-semibold tracking-wider text-slate-500 uppercase">Review today</p>
        <h2 class="mt-1 text-2xl font-bold text-slate-900">
          {{ count }} <span class="text-slate-400">{{ count === 1 ? 'item' : 'items' }} due</span>
        </h2>
        <p v-if="parts" class="mt-0.5 text-sm text-slate-500">{{ parts }}</p>
      </div>
      <span
        class="grid size-12 shrink-0 place-items-center rounded-2xl bg-amber-50 text-xl text-amber-600"
      >
        <HistoryOutlined />
      </span>
    </div>

    <button
      v-if="count"
      type="button"
      class="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 font-semibold text-white transition-colors hover:bg-indigo-700 active:bg-indigo-800"
      @click="emit('practice', dueToday)"
    >
      <ThunderboltFilled /> Start review
    </button>

    <p class="text-sm text-slate-500">
      <template v-if="count">
        Wrong answers come back tomorrow; each right answer in a row waits longer (1, 3, 7, 14, 30
        days).
      </template>
      <template v-else-if="Object.keys(state.items).length">
        All caught up 🎉 Practised items come back here when they're due.
      </template>
      <template v-else>Practise a lesson or words and they'll come back here to review.</template>
      <template v-if="tomorrow > 0"> {{ tomorrow }} more due tomorrow.</template>
    </p>
  </section>
</template>
