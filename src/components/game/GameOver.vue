<script setup lang="ts">
import { TrophyFilled } from '@ant-design/icons-vue'
import PracticeResult from '@/components/practice/PracticeResult.vue'
import SpeakButton from '@/components/SpeakButton.vue'
import type { GameRound } from '@/game/rounds'

defineProps<{
  score: number
  total: number
  points: number
  best: number
  newBest: boolean
  missed: GameRound[]
}>()
defineEmits<{ start: [] }>()
</script>

<template>
  <div
    class="pointer-events-auto flex max-h-full w-full max-w-md flex-col overflow-y-auto overscroll-contain rounded-3xl bg-white px-4 pb-4 sm:px-6"
  >
    <PracticeResult :score="score" :total="total" noun="words">
      <p class="flex items-center justify-center gap-1.5 text-sm font-bold text-sun-700">
        <TrophyFilled />
        {{ newBest ? `New best: ${points} points!` : `${points} points. Your best: ${best}` }}
      </p>
      <a-button type="primary" size="large" block @click="$emit('start')">Play again</a-button>
    </PracticeResult>

    <section v-if="missed.length" class="flex flex-col gap-1">
      <h2 class="text-base font-extrabold text-slate-900">Words to remember</h2>
      <ul class="flex flex-col divide-y divide-slate-100">
        <li v-for="{ id, word } in missed" :key="id" class="flex items-center gap-3 py-2">
          <div class="min-w-0 flex-1">
            <p class="font-bold break-words text-slate-900">{{ word.word }}</p>
            <p class="text-sm break-words text-slate-600">{{ word.meaning }}</p>
          </div>
          <SpeakButton :text="word.word" />
        </li>
      </ul>
    </section>
  </div>
</template>
