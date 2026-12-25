<script setup lang="ts">
import { computed, ref } from 'vue'
import { CheckOutlined, RedoOutlined, RetweetOutlined } from '@ant-design/icons-vue'
import { useProgress } from '@/composables/useProgress'
import { shuffle } from '@/utils/text'
import CategoryPill from '../CategoryPill.vue'
import SpeakButton from '../SpeakButton.vue'
import ExerciseShell from './ExerciseShell.vue'
import ProgressHeader from './ProgressHeader.vue'
import RoundResult from './RoundResult.vue'
import { useRound } from './useRound'
import type { Flashcard } from '@/types/exercise'

const props = defineProps<{ cards: Flashcard[] }>()

const { record } = useProgress()
const round = useRound(props.cards)
const { index, total, item: card, score, missed } = round

const flipped = ref(false)

// The English side: a vocabulary card's word (front), a lesson card's correct phrase (back)
const listenText = computed(() => {
  if (!card.value) return ''
  if (card.value.lessonId.startsWith('vocab:')) return card.value.front
  return flipped.value ? card.value.back : ''
})

function answer(gotIt: boolean) {
  if (!card.value) return
  record(card.value.id, gotIt)
  round.answer(gotIt)
  flipped.value = false
  round.next()
}

function restart(cards: Flashcard[]) {
  flipped.value = false
  round.restart(cards)
}

const faceClass =
  'flex min-h-72 flex-col gap-4 rounded-3xl p-5 backface-hidden [grid-area:1/1] sm:p-6'
</script>

<template>
  <ExerciseShell v-if="card">
    <ProgressHeader :index="index" :total="total" :score="score" score-label="known" />

    <!-- Tap to flip: both faces share one grid cell so the card takes the taller face's height.
         Keyed by card so the next one starts on its front instead of flipping back -->
    <button
      :key="index"
      type="button"
      class="perspective-[1200px]"
      :aria-label="flipped ? `Answer: ${card.back}. Turn back` : `${card.front}. Show the answer`"
      @click="flipped = !flipped"
    >
      <div
        :class="[
          'grid transition-transform duration-500 transform-3d motion-reduce:transition-none',
          flipped && 'rotate-y-180',
        ]"
      >
        <div :class="[faceClass, 'bg-brand-50']">
          <CategoryPill v-if="card.category" :category="card.category" class="self-center" />
          <p class="my-auto text-2xl leading-snug font-extrabold break-words text-slate-900">
            {{ card.front }}
          </p>
          <p class="flex items-center justify-center gap-2 text-sm font-semibold text-brand-700">
            <RetweetOutlined /> Tap to see the answer
          </p>
        </div>

        <div :class="[faceClass, 'rotate-y-180 bg-emerald-50']">
          <p class="text-sm font-bold text-emerald-700">Answer</p>
          <p class="my-auto text-2xl leading-snug font-extrabold break-words text-emerald-900">
            {{ card.back }}
          </p>
          <p v-if="card.note" class="text-sm leading-relaxed text-slate-700">{{ card.note }}</p>
        </div>
      </div>
    </button>

    <div
      v-if="listenText"
      class="-my-2 flex items-center justify-center gap-1 text-sm font-semibold text-slate-600"
    >
      <SpeakButton :text="listenText" /> Listen
    </div>

    <template #actions>
      <div v-if="flipped" class="flex flex-col gap-2">
        <p class="text-center text-sm font-semibold text-slate-600">Did you know it?</p>
        <div class="grid grid-cols-2 gap-2">
          <a-button
            size="large"
            block
            class="flex! items-center justify-center"
            @click="answer(false)"
          >
            <template #icon><RedoOutlined /></template>
            Not yet
          </a-button>
          <a-button
            size="large"
            block
            type="primary"
            class="flex! items-center justify-center"
            @click="answer(true)"
          >
            <template #icon><CheckOutlined /></template>
            Got it
          </a-button>
        </div>
      </div>
      <a-button v-else size="large" type="primary" block @click="flipped = true">
        Show answer
      </a-button>
    </template>
  </ExerciseShell>

  <RoundResult
    v-else
    :score="score"
    :total="total"
    :missed="missed.length"
    noun="known"
    @retry="restart(missed)"
    @restart="restart(shuffle(cards))"
  />
</template>
