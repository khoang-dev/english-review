<script setup lang="ts">
import type { GameRound } from '@/game/rounds'

/** One button per lane with its word. Tapping the lane you're in rushes to the gate. */
const props = defineProps<{ round: GameRound; lane: number; chosen: number | null }>()
defineEmits<{ choose: [lane: number] }>()

function tone(i: number) {
  if (props.chosen !== null) {
    if (i === props.round.answer) return 'bg-emerald-600 text-white'
    if (i === props.chosen) return 'bg-rose-600 text-white'
    return 'bg-white/80 text-slate-600'
  }
  return i === props.lane ? 'bg-brand-600 text-white' : 'bg-white text-slate-900'
}
</script>

<template>
  <div class="grid grid-cols-3 gap-2" role="group" aria-label="Lanes">
    <button
      v-for="(option, i) in round.options"
      :key="i"
      type="button"
      :aria-pressed="i === lane"
      :aria-disabled="chosen !== null"
      :class="[
        'min-h-16 min-w-0 rounded-2xl px-1.5 py-2 text-sm leading-tight font-bold break-words transition-colors sm:text-base',
        tone(i),
      ]"
      @click="$emit('choose', i)"
    >
      {{ option }}
    </button>
  </div>
</template>
