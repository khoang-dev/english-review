<script setup lang="ts">
import { computed, ref } from 'vue'
import FillBlanks from './FillBlanks.vue'
import FlashcardDeck from './FlashcardDeck.vue'
import QuizExercise from './QuizExercise.vue'
import RewriteExercise from './RewriteExercise.vue'
import DictationExercise from './DictationExercise.vue'
import SpeakingExercise from './SpeakingExercise.vue'
import SegmentedTabs from '@/components/ui/SegmentedTabs.vue'
import { availableModes } from './modes'
import type { ExerciseSet, PracticeTab } from '@/types/exercise'

const props = withDefaults(defineProps<{ set: ExerciseSet; initialTab?: PracticeTab }>(), {
  initialTab: 'flashcards',
})

// Counts are in each exercise's progress header, so labels stay short enough for 360px
const options = computed(() =>
  availableModes(props.set).map(({ tab, shortLabel }) => ({ value: tab, label: shortLabel })),
)

const tab = ref<PracticeTab>(
  options.value.some((option) => option.value === props.initialTab)
    ? props.initialTab
    : (options.value[0]?.value ?? 'flashcards'),
)
</script>

<template>
  <div class="flex min-h-full flex-col gap-5">
    <template v-if="options.length">
      <SegmentedTabs
        v-if="options.length > 1"
        v-model="tab"
        :options="options"
        label="Exercise type"
        class="-mx-2 -mt-2 shrink-0"
      />

      <!-- Keyed by tab so each exercise starts fresh when you switch -->
      <FlashcardDeck v-if="tab === 'flashcards'" key="flashcards" :cards="set.flashcards" />
      <QuizExercise v-else-if="tab === 'quiz'" key="quiz" :questions="set.quiz" />
      <FillBlanks v-else-if="tab === 'blanks'" key="blanks" :items="set.blanks" />
      <RewriteExercise v-else-if="tab === 'rewrite'" key="rewrite" :items="set.rewrite" />
      <DictationExercise v-else-if="tab === 'dictation'" key="dictation" :items="set.dictation" />
      <SpeakingExercise v-else key="speaking" :items="set.speaking" />
    </template>

    <p v-else class="py-10 text-center text-base text-slate-600">Nothing to practise here yet.</p>
  </div>
</template>
