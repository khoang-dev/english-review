<script setup lang="ts">
import { ref } from 'vue'
import { useWordRun } from '@/game/wordRun/useWordRun'
import GameFrame from '@/components/game/GameFrame.vue'
import GameHud from '@/components/game/GameHud.vue'
import GameOver from '@/components/game/GameOver.vue'
import GamePrompt from '@/components/game/GamePrompt.vue'
import GameStart from '@/components/game/GameStart.vue'
import LaneButtons from '@/components/game/LaneButtons.vue'

const canvas = ref<HTMLCanvasElement | null>(null)
const {
  phase,
  paused,
  playing,
  unsupported,
  rounds,
  round,
  index,
  lane,
  chosen,
  hearts,
  points,
  combo,
  right,
  missed,
  best,
  newBest,
  sound,
  start,
  choose,
  setLane,
  setPaused,
  toggleSound,
} = useWordRun(canvas)

// Swiping on the road changes lane too
let startX = 0
function onPointerDown(event: PointerEvent) {
  startX = event.clientX
}
function onPointerUp(event: PointerEvent) {
  const moved = event.clientX - startX
  if (phase.value === 'running' && !paused.value && Math.abs(moved) > 30)
    setLane(lane.value + Math.sign(moved))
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
        class="absolute inset-0 size-full touch-pan-y"
        aria-hidden="true"
        @pointerdown="onPointerDown"
        @pointerup="onPointerUp"
      />
    </template>

    <template #play>
      <!-- The road stays touchable between the two bars -->
      <div
        v-if="round"
        class="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-4"
      >
        <div class="pointer-events-auto flex flex-col gap-2">
          <GameHud
            :hearts="hearts"
            :points="points"
            :position="index + 1"
            :total="rounds.length"
            :sound="sound"
            @toggle-sound="toggleSound"
            @pause="setPaused(true)"
          />
          <GamePrompt :round="round" :chosen="chosen" :combo="combo" />
        </div>
        <LaneButtons
          class="pointer-events-auto mx-auto w-full max-w-xl"
          :round="round"
          :lane="lane"
          :chosen="chosen"
          @choose="choose"
        />
      </div>
    </template>

    <template #menu>
      <GameOver
        v-if="phase === 'over'"
        :score="right"
        :total="rounds.length"
        :points="points"
        :best="best"
        :new-best="newBest"
        :missed="missed"
        @start="start"
      />
      <GameStart
        v-else
        title="Word Run"
        text="Read the meaning, then run through the gate with the right English word."
        :best="best"
        @start="start"
      >
        <span class="md:hidden">Tap a word to change lane. Tap it again to speed up.</span>
        <span class="hidden md:inline">Use ← → to change lane and ↑ to speed up.</span>
      </GameStart>
    </template>
  </GameFrame>
</template>
