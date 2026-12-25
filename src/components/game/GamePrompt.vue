<script setup lang="ts">
import { computed } from 'vue'
import { CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons-vue'
import type { GameRound } from '@/game/rounds'

/** The meaning to look for; after the gate, whether it was right and what the word is. */
const props = withDefaults(
  defineProps<{ round: GameRound; chosen: number | null; combo: number; wrongText?: string }>(),
  { wrongText: 'Not quite. It is' },
)

const correct = computed(() => (props.chosen === null ? null : props.chosen === props.round.answer))
</script>

<template>
  <div class="mx-auto w-full max-w-md rounded-3xl bg-white px-4 py-3 text-center" role="status">
    <p v-if="correct === null" class="text-sm text-slate-600">
      Which word means… ({{ round.word.pos }})
    </p>
    <p
      v-else
      :class="[
        'flex items-center justify-center gap-1.5 text-sm font-bold',
        correct ? 'text-emerald-700' : 'text-rose-700',
      ]"
    >
      <CheckCircleFilled v-if="correct" />
      <CloseCircleFilled v-else />
      {{ correct ? (combo > 1 ? `Right! ${combo} in a row` : 'Right!') : wrongText }}
      <span class="text-slate-900">{{ round.word.word }}</span>
    </p>
    <p class="text-lg leading-snug font-extrabold break-words text-slate-900">
      {{ round.word.meaning }}
    </p>
    <slot />
  </div>
</template>
