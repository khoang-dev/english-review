<script setup lang="ts">
import { computed } from 'vue'
import { RedoOutlined, TrophyFilled } from '@ant-design/icons-vue'
import { useCourses } from '@/composables/useCourses'
import { useProgress } from '@/composables/useProgress'
import { nextPart } from '@/data/courses'
import { DAILY_GOAL } from '@/utils/goal'
import DictationExercise from './DictationExercise.vue'
import SpeakingExercise from './SpeakingExercise.vue'
import FillBlanks from './FillBlanks.vue'
import FlashcardDeck from './FlashcardDeck.vue'
import QuizExercise from './QuizExercise.vue'
import RewriteExercise from './RewriteExercise.vue'
import { useSession } from './useSession'
import type { Exercise } from '@/types/exercise'

/** Today's session: exercises of every kind one after another, then how it went. */
const props = defineProps<{ exercises: Exercise[] }>()
defineEmits<{ close: [] }>()

const { current, index, isRepeat, score, firstTry } = useSession(props.exercises)
const { doneToday } = useProgress()
const { state: courses } = useCourses()

const answered = computed(() => firstTry.value.size)
const left = computed(() => Math.max(0, DAILY_GOAL - doneToday.value))
const next = computed(() => nextPart(courses.courses))
</script>

<template>
  <div class="flex min-h-full flex-col gap-3">
    <template v-if="current">
      <p
        v-if="isRepeat"
        class="flex items-center gap-2 self-start rounded-full bg-sun-100 px-3 py-1 text-sm font-bold text-sun-900"
      >
        <RedoOutlined /> Once more: you missed this one
      </p>
      <!-- Keyed by position so every exercise starts fresh, also when one comes back -->
      <FlashcardDeck v-if="current.kind === 'flashcard'" :key="index" :cards="[current]" />
      <QuizExercise v-else-if="current.kind === 'quiz'" :key="index" :questions="[current]" />
      <FillBlanks v-else-if="current.kind === 'blank'" :key="index" :items="[current]" />
      <RewriteExercise v-else-if="current.kind === 'rewrite'" :key="index" :items="[current]" />
      <DictationExercise v-else-if="current.kind === 'dictation'" :key="index" :items="[current]" />
      <SpeakingExercise v-else :key="index" :items="[current]" />
    </template>

    <div v-else class="flex grow flex-col items-center justify-center gap-5 py-6 text-center">
      <span
        class="grid size-24 place-items-center rounded-full bg-sun-100 text-5xl text-sun-700"
        aria-hidden="true"
      >
        <TrophyFilled />
      </span>
      <div class="flex max-w-sm flex-col gap-1.5">
        <h3 class="text-2xl font-extrabold text-slate-900">Session finished!</h3>
        <p class="text-base text-slate-600">
          {{ score }} of {{ answered }} right on the first try.
          <template v-if="score < answered">The ones you missed come back tomorrow.</template>
        </p>
        <p class="text-base font-bold text-slate-800">
          {{
            left
              ? `${left} more today and the day counts for your streak.`
              : 'Today counts for your streak.'
          }}
        </p>
      </div>
      <div v-if="next" class="w-full max-w-sm rounded-2xl bg-brand-50 p-4">
        <p class="text-sm font-semibold text-slate-600">Next course part</p>
        <p class="font-bold break-words text-slate-900">{{ next.label }}</p>
      </div>
      <a-button type="primary" size="large" block class="max-w-sm" @click="$emit('close')">
        Back to the plan
      </a-button>
    </div>
  </div>
</template>
