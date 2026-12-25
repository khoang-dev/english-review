<script setup lang="ts">
import { computed } from 'vue'
import { getVocabExercises } from '@/data/vocabulary'
import { formatLongDate } from '@/utils/date'
import PracticeModes from './review/PracticeModes.vue'
import WordList from './review/WordList.vue'
import AppCard from './ui/AppCard.vue'
import type { VocabDay } from '@/types/vocabulary'
import type { ExerciseSet, PracticeTab } from '@/types/exercise'

/** A day's words: what they are about, ways to practise them, and the words themselves. */
const props = defineProps<{ day: VocabDay }>()

const emit = defineEmits<{ practice: [set: ExerciseSet, tab?: PracticeTab] }>()

const exercises = computed(() => getVocabExercises(props.day))
</script>

<template>
  <article class="flex flex-col gap-4">
    <AppCard>
      <div>
        <p class="text-sm font-semibold text-slate-600">
          Vocabulary · {{ formatLongDate(day.date) }}
        </p>
        <h2 class="mt-0.5 text-2xl font-extrabold break-words text-slate-900">
          {{ day.title || 'New words' }}
        </h2>
      </div>
    </AppCard>
    <PracticeModes :exercises="exercises" @practice="(set, tab) => emit('practice', set, tab)" />
    <WordList :words="day.words" />
  </article>
</template>
