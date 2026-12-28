<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons-vue'
import type { GameRound } from '@/game/rounds'

/** The meaning to look for; after the gate, how it went and what the word was. */
const props = defineProps<{
  round: GameRound | undefined
  chosen: number | null
  position: number
  total: number
  points: number
  combo: number
  /** Shown while there is no question. */
  idle: string
}>()

const correct = computed(() => props.chosen === props.round?.answer)

/** What the last answer was worth. */
const gained = ref(0)
watch([() => props.points, () => props.chosen], ([points, chosen], [before, last]) => {
  if (chosen !== null && last === null) gained.value = points - before
})

const praise = computed(() =>
  props.combo >= 6 ? 'Amazing!' : props.combo >= 3 ? 'Great!' : 'Nice!',
)
/** Long meanings are smaller, so that two lines are enough. */
const size = computed(() => {
  const length = props.round?.word.meaning.length ?? 0
  if (length <= 22) return 'text-2xl'
  return length <= 50 ? 'text-lg sm:text-xl md:text-2xl' : 'text-base sm:text-lg md:text-2xl'
})
</script>

<template>
  <div class="text-center" role="status">
    <!-- As high as two lines from the start, so that the strip keeps its size -->
    <div v-if="!round" class="grid min-h-17 place-items-center md:min-h-20">
      <p class="text-xl font-extrabold md:text-2xl">{{ idle }}</p>
    </div>

    <div
      v-else-if="chosen === null"
      :key="round.id"
      class="flex min-h-17 animate-pop flex-col motion-reduce:animate-none md:min-h-20"
    >
      <p class="flex justify-between gap-2 text-sm leading-tight text-dusk-200">
        <span>Which word means… ({{ round.word.pos }})</span>
        <span class="font-bold tabular-nums" :aria-label="`Word ${position} of ${total}`">
          {{ position }}/{{ total }}
        </span>
      </p>
      <p class="grid flex-1 place-items-center">
        <span :class="['leading-tight font-extrabold text-balance break-words', size]" lang="vi">
          {{ round.word.meaning }}
        </span>
      </p>
    </div>

    <div
      v-else
      class="flex min-h-17 animate-pop flex-col items-center justify-center motion-reduce:animate-none md:min-h-20"
    >
      <p
        :class="[
          'flex items-center gap-1.5 text-sm font-extrabold',
          correct ? 'text-emerald-300' : 'text-rose-300',
        ]"
      >
        <CheckCircleFilled v-if="correct" />
        <CloseCircleFilled v-else />
        {{ correct ? praise : 'The word was' }}
        <span v-if="correct && gained > 0" class="tabular-nums">+{{ gained }}</span>
      </p>
      <p class="flex flex-wrap items-baseline justify-center gap-x-2 leading-tight">
        <span class="text-xl font-extrabold md:text-2xl">{{ round.word.word }}</span>
        <span v-if="round.word.ipa" class="text-base text-dusk-200">/{{ round.word.ipa }}/</span>
      </p>
      <p class="text-sm leading-tight font-bold text-balance md:text-base" lang="vi">
        {{ round.word.meaning }}
      </p>
    </div>
  </div>
</template>
