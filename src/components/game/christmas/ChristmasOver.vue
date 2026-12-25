<script setup lang="ts">
import { computed } from 'vue'
import { TrophyFilled } from '@ant-design/icons-vue'
import SpeakButton from '@/components/SpeakButton.vue'
import type { GameRound } from '@/game/rounds'

/** Christmas card after the game. */
const props = defineProps<{
  rounds: GameRound[]
  results: boolean[]
  score: number
  points: number
  best: number
  newBest: boolean
}>()
defineEmits<{ start: [] }>()

/** Words you missed first: those are the ones to read again. */
const words = computed(() =>
  props.rounds
    .map(({ id, word }, i) => ({ id, word, right: !!props.results[i] }))
    .sort((a, b) => Number(a.right) - Number(b.right)),
)
</script>

<template>
  <section
    class="flex min-h-0 w-full flex-col gap-2 rounded-3xl bg-snow p-4 text-center outline-2 -outline-offset-8 outline-berry-600/25 sm:p-6"
  >
    <div>
      <h1 class="font-festive text-3xl font-normal text-berry-700 sm:text-4xl">Merry Christmas!</h1>
      <p class="mt-1 text-base text-slate-700">
        You spelled <b>{{ score }} of {{ rounds.length }}</b> words.
      </p>
      <p class="flex items-center justify-center gap-1.5 text-sm font-bold text-sun-700">
        <TrophyFilled />
        {{ newBest ? `New best: ${points} points!` : `${points} points. Your best: ${best}` }}
      </p>
    </div>
    <ul
      class="flex min-h-0 flex-1 flex-col divide-y divide-berry-700/10 overflow-y-auto overscroll-contain px-2 text-left"
      aria-label="Words on your tree"
    >
      <li v-for="{ id, word, right } in words" :key="id" class="flex items-center gap-3 py-1.5">
        <div class="min-w-0 flex-1">
          <p class="font-bold break-words text-slate-900">
            {{ word.word }}
            <span v-if="!right" class="text-xs font-bold text-berry-600">practise again</span>
          </p>
          <p class="text-sm break-words text-slate-600">{{ word.meaning }}</p>
        </div>
        <SpeakButton :text="word.word" />
      </li>
    </ul>
    <button
      type="button"
      class="h-12 shrink-0 rounded-2xl bg-berry-600 text-base font-extrabold text-white hover:bg-berry-700 active:bg-berry-700"
      @click="$emit('start')"
    >
      Play again
    </button>
  </section>
</template>
