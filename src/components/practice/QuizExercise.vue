<script setup lang="ts">
import { computed, ref } from 'vue'
import { CheckOutlined, CloseOutlined } from '@ant-design/icons-vue'
import { useProgress } from '@/composables/useProgress'
import { shuffle } from '@/utils/text'
import CategoryPill from '../CategoryPill.vue'
import IssueList from '../IssueList.vue'
import SpeakButton from '../SpeakButton.vue'
import ExerciseShell from './ExerciseShell.vue'
import ProgressHeader from './ProgressHeader.vue'
import RoundResult from './RoundResult.vue'
import { useRound } from './useRound'
import type { QuizQuestion } from '@/types/exercise'

const props = defineProps<{ questions: QuizQuestion[] }>()

const { record } = useProgress()
const round = useRound(props.questions)
const { index, total, item: question, isLast, score, missed } = round

// Shuffled once per question so the answer isn't always in the same place
const options = computed(() =>
  shuffle(
    (question.value?.options ?? []).map((text, i) => ({
      text,
      correct: i === question.value?.answer,
    })),
  ),
)

const selected = ref<number | null>(null)
const answered = computed(() => selected.value !== null)
const answeredRight = computed(
  () => selected.value !== null && !!options.value[selected.value]?.correct,
)
const correctText = computed(() => options.value.find((o) => o.correct)?.text ?? '')

const letters = ['A', 'B', 'C', 'D']

function choose(i: number) {
  if (answered.value || !question.value) return
  selected.value = i
  record(question.value.id, answeredRight.value)
  round.answer(answeredRight.value)
}

function next() {
  selected.value = null
  round.next()
}

function restart(questions: QuizQuestion[]) {
  selected.value = null
  round.restart(questions)
}

type OptionState = 'open' | 'right' | 'wrong' | 'other'

function optionState(i: number, correct: boolean): OptionState {
  if (!answered.value) return 'open'
  if (correct) return 'right'
  return i === selected.value ? 'wrong' : 'other'
}

const optionClass: Record<OptionState, string> = {
  open: 'bg-brand-50 text-slate-900 hover:bg-brand-100 active:bg-brand-200',
  right: 'bg-emerald-100 text-emerald-900',
  wrong: 'bg-rose-100 text-rose-900',
  other: 'bg-slate-50 text-slate-600',
}
const badgeClass: Record<OptionState, string> = {
  open: 'bg-white text-brand-700',
  right: 'bg-emerald-600 text-white',
  wrong: 'bg-rose-600 text-white',
  other: 'bg-white text-slate-600',
}
</script>

<template>
  <ExerciseShell
    v-if="question"
    :verdict="answered ? (answeredRight ? 'right' : 'wrong') : null"
    :message="answeredRight ? 'Correct, well done!' : 'Not quite. The green one is right.'"
  >
    <ProgressHeader :index="index" :total="total" :score="score" :answered="answered" />

    <div class="flex flex-col items-start gap-2">
      <CategoryPill v-if="question.category" :category="question.category" />
      <h3 class="text-xl leading-snug font-extrabold break-words text-slate-900">
        {{ question.prompt }}
      </h3>
    </div>

    <div class="flex flex-col gap-2.5" role="group" aria-label="Answers">
      <button
        v-for="(option, i) in options"
        :key="option.text"
        type="button"
        :aria-disabled="answered"
        :class="[
          'flex min-h-14 items-center gap-3 rounded-2xl p-3 text-left text-base leading-snug font-semibold transition-colors',
          optionClass[optionState(i, option.correct)],
        ]"
        @click="choose(i)"
      >
        <span
          :class="[
            'grid size-8 shrink-0 place-items-center rounded-full text-sm font-extrabold',
            badgeClass[optionState(i, option.correct)],
          ]"
        >
          <CheckOutlined v-if="answered && option.correct" aria-label="Right answer" />
          <CloseOutlined v-else-if="selected === i" aria-label="Your answer, wrong" />
          <template v-else>{{ letters[i] }}</template>
        </span>
        <span class="min-w-0 flex-1 break-words">{{ option.text }}</span>
      </button>
    </div>

    <div v-if="answered" class="flex flex-col gap-3">
      <div class="-my-2 flex items-center gap-1 text-sm font-semibold text-slate-600">
        <SpeakButton :text="correctText" label="Listen to the right answer" />
        Listen to the right answer
      </div>
      <p v-if="question.explanation" class="text-base leading-relaxed text-slate-700">
        {{ question.explanation }}
      </p>
      <IssueList v-if="question.issues" :issues="question.issues" />
    </div>

    <template v-if="answered" #actions>
      <a-button type="primary" size="large" block @click="next">
        {{ isLast ? 'See results' : 'Next question' }}
      </a-button>
    </template>
  </ExerciseShell>

  <RoundResult
    v-else
    :score="score"
    :total="total"
    :missed="missed.length"
    @retry="restart(missed)"
    @restart="restart(shuffle(questions))"
  />
</template>
