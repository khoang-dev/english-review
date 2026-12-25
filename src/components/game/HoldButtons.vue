<script setup lang="ts">
import type { GameRound } from '@/game/rounds'
import type { Light } from '@/game/redLight/engine'

/** One button per answer: you run to it for as long as you hold it. */
const props = defineProps<{
  round: GameRound
  /** The one being held. */
  lane: number | null
  chosen: number | null
  light: Light
}>()
const emit = defineEmits<{ hold: [lane: number]; release: [] }>()

// Same order as the pads on the field (LANE_COLORS in src/game/redLight/models.ts)
const laneClass = ['border-orange-400', 'border-sky-400', 'border-violet-400']

function tone(i: number) {
  if (props.chosen !== null) {
    if (i === props.round.answer) return 'border-emerald-700 bg-emerald-600 text-white'
    if (i === props.chosen) return 'border-rose-700 bg-rose-600 text-white'
    return 'border-transparent bg-white/80 text-slate-600'
  }
  if (i !== props.lane) return `${laneClass[i]} bg-white text-slate-900`
  return props.light === 'green'
    ? 'translate-y-1 border-brand-800 bg-brand-600 text-white'
    : 'translate-y-1 border-rose-800 bg-rose-600 text-white'
}

/** A long single word doesn't fit a third of a phone at the normal size. */
function size(option: string) {
  const longest = Math.max(...option.split(' ').map((word) => word.length))
  return longest > 11 ? 'text-xs' : 'text-sm'
}

function press(event: PointerEvent, i: number) {
  // Keep getting events when the finger slides off the button
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  emit('hold', i)
}
</script>

<template>
  <div class="grid w-full grid-cols-3 gap-2" role="group" aria-label="Hold to run">
    <button
      v-for="(option, i) in round.options"
      :key="i"
      type="button"
      :aria-disabled="chosen !== null"
      :class="[
        'min-h-20 min-w-0 touch-none rounded-2xl border-b-6 px-1 py-2 leading-tight font-extrabold break-words transition-[background-color,translate] duration-100 [-webkit-touch-callout:none] sm:text-lg',
        size(option),
        tone(i),
      ]"
      @pointerdown="press($event, i)"
      @pointerup="emit('release')"
      @pointercancel="emit('release')"
      @lostpointercapture="emit('release')"
      @keydown.space.prevent="!$event.repeat && emit('hold', i)"
      @keyup.space.prevent="emit('release')"
      @contextmenu.prevent
    >
      {{ option }}
    </button>
  </div>
</template>
