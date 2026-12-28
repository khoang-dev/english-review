<script setup lang="ts">
import { ref } from 'vue'
import { useRacer } from '@/game/racer/useRacer'
import { GATES, RIVALS } from '@/game/racer/track'
import { useInsets } from '@/game/useInsets'
import GameFrame from '@/components/game/GameFrame.vue'
import Garage from './Garage.vue'
import RaceCountdown from './RaceCountdown.vue'
import RaceHud from './RaceHud.vue'
import RaceResult from './RaceResult.vue'

const canvas = ref<HTMLCanvasElement | null>(null)
const {
  phase,
  loaded,
  paused,
  playing,
  unsupported,
  veiled,
  car,
  paint,
  chooseCar,
  round,
  index,
  lane,
  chosen,
  asking,
  countdown,
  place,
  race,
  points,
  combo,
  right,
  missed,
  best,
  newBest,
  sound,
  start,
  openGarage,
  choose,
  setLane,
  setPaused,
  setInsets,
  drag,
  unlockSound,
  toggleSound,
} = useRacer(canvas)

useInsets(canvas, [phase, asking, car, loaded], setInsets)

// On the picture: swipe to change lane in the race, drag to turn the car in the garage
let from: { x: number; y: number } | null = null
function onPointerDown(event: PointerEvent) {
  unlockSound()
  from = { x: event.clientX, y: event.clientY }
}
function onPointerMove(event: PointerEvent) {
  if (!from || playing.value) return
  drag({ x: event.clientX - from.x, y: event.clientY - from.y })
  from = { x: event.clientX, y: event.clientY }
}
function onPointerUp(event: PointerEvent) {
  const moved = from ? event.clientX - from.x : 0
  from = null
  drag(null)
  if (playing.value && !paused.value && Math.abs(moved) > 30) setLane(lane.value + Math.sign(moved))
}
</script>

<template>
  <GameFrame
    :playing="playing"
    :paused="paused"
    :unsupported="unsupported"
    @resume="setPaused(false)"
    @restart="start"
  >
    <template #scene>
      <canvas
        ref="canvas"
        class="absolute inset-0 size-full touch-pan-y bg-night-900"
        aria-hidden="true"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
        @pointerleave="onPointerUp"
      />
      <div
        class="pointer-events-none absolute inset-0 bg-night-900 transition-opacity duration-300"
        :class="veiled ? 'opacity-100' : 'opacity-0'"
      />
    </template>

    <template #play>
      <RaceHud
        :round="asking ? round : undefined"
        :lane="lane"
        :chosen="chosen"
        :position="index + 1"
        :total="GATES.length"
        :place="race.place"
        :cars="RIVALS + 1"
        :speed="race.speed"
        :boost="race.boost"
        :progress="race.progress"
        :rivals="race.rivals"
        :points="points"
        :combo="combo"
        :sound="sound"
        @choose="choose"
        @toggle-sound="toggleSound"
        @pause="setPaused(true)"
      />
      <RaceCountdown :stage="countdown" />
    </template>

    <template #menu>
      <RaceResult
        v-if="phase === 'over'"
        :place="place"
        :cars="RIVALS + 1"
        :score="right"
        :total="GATES.length"
        :points="points"
        :best="best"
        :new-best="newBest"
        :missed="missed.map((item) => item.word)"
        @again="start"
        @garage="openGarage"
      />
      <Garage
        v-else
        :car="car"
        :paint="paint"
        :best="best"
        :loading="!loaded"
        @car="chooseCar"
        @paint="paint = $event"
        @start="start"
      />
    </template>
  </GameFrame>
</template>
