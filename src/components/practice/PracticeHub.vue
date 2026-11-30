<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import FillBlanks from './FillBlanks.vue'
import FlashcardDeck from './FlashcardDeck.vue'
import QuizExercise from './QuizExercise.vue'
import RewriteExercise from './RewriteExercise.vue'
import DictationExercise from './DictationExercise.vue'
import { speechSupported } from '@/composables/useSpeech'
import type { ExerciseSet, PracticeTab } from '@/types/exercise'

const props = withDefaults(defineProps<{ set: ExerciseSet; initialTab?: PracticeTab }>(), {
  initialTab: 'flashcards',
})

const tabLabels: Record<PracticeTab, string> = {
  flashcards: 'Cards',
  quiz: 'Quiz',
  blanks: 'Blanks',
  rewrite: 'Rewrite',
  dictation: 'Listen',
}

const tabs = computed(() =>
  (Object.keys(tabLabels) as PracticeTab[]).filter(
    // Dictation needs the browser's speech
    (key) => props.set[key].length && (key !== 'dictation' || speechSupported),
  ),
)

const tab = ref<PracticeTab>(
  props.set[props.initialTab].length ? props.initialTab : (tabs.value[0] ?? 'flashcards'),
)

// Keep the chosen kind visible in the scrolling row
const tabRow = ref<HTMLElement | null>(null)
async function showActiveTab() {
  await nextTick()
  tabRow.value
    ?.querySelector('[aria-pressed="true"]')
    ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
onMounted(showActiveTab)
watch(tab, showActiveTab)

const options = computed(() =>
  // Counts are in each exercise's progress header — labels stay short enough for 360px
  tabs.value.map((key) => ({ value: key, label: tabLabels[key] })),
)
</script>

<template>
  <div class="flex flex-col gap-5">
    <template v-if="tabs.length">
      <!-- Up to five kinds: a row that scrolls on its own when it doesn't fit (360px) -->
      <div
        ref="tabRow"
        class="-mx-1 flex gap-1.5 overflow-x-auto rounded-2xl bg-slate-100 p-1 [scrollbar-width:none]"
        role="group"
        aria-label="Exercise type"
      >
        <button
          v-for="option in options"
          :key="option.value"
          type="button"
          :aria-pressed="tab === option.value"
          :class="[
            'min-h-10 shrink-0 grow rounded-xl px-3 text-sm font-semibold transition-colors',
            tab === option.value
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500 hover:text-slate-700 active:bg-slate-200',
          ]"
          @click="tab = option.value"
        >
          {{ option.label }}
        </button>
      </div>

      <!-- Keyed by tab so each exercise starts fresh when you switch -->
      <FlashcardDeck v-if="tab === 'flashcards'" key="flashcards" :cards="set.flashcards" />
      <QuizExercise v-else-if="tab === 'quiz'" key="quiz" :questions="set.quiz" />
      <FillBlanks v-else-if="tab === 'blanks'" key="blanks" :items="set.blanks" />
      <RewriteExercise v-else-if="tab === 'rewrite'" key="rewrite" :items="set.rewrite" />
      <DictationExercise v-else key="dictation" :items="set.dictation" />
    </template>

    <p v-else class="py-10 text-center text-sm text-slate-500">Nothing to practise here yet.</p>
  </div>
</template>
