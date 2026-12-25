<script setup lang="ts">
import { ref } from 'vue'
import { tabRoute } from '@/router/tabs'
import { useWordRun } from '@/game/useWordRun'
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
  <div class="px-4">
    <!-- Fills the screen between the top bar and the phone tab bar -->
    <div
      class="relative h-[calc(100dvh-11.5rem)] min-h-112 overflow-hidden rounded-3xl bg-brand-100 md:h-[calc(100dvh-8rem)]"
    >
      <canvas
        ref="canvas"
        class="absolute inset-0 size-full touch-pan-y"
        aria-hidden="true"
        @pointerdown="onPointerDown"
        @pointerup="onPointerUp"
      />

      <div
        v-if="unsupported"
        class="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center"
      >
        <p class="text-base text-slate-700">
          This browser can't show 3D graphics, so the game won't run here.
        </p>
        <RouterLink
          :to="tabRoute('review')"
          class="flex min-h-11 items-center rounded-xl bg-brand-600 px-5 font-bold text-white hover:text-white"
        >
          Go to daily review
        </RouterLink>
      </div>

      <template v-else-if="playing && round">
        <!-- The road stays touchable between the two bars -->
        <div class="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-4">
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
        <div
          v-if="paused"
          class="absolute inset-0 grid place-items-center bg-brand-900/50 p-4"
          role="dialog"
          aria-label="Paused"
        >
          <div class="flex w-full max-w-xs flex-col gap-3 rounded-3xl bg-white p-5 text-center">
            <h2 class="text-xl font-extrabold text-slate-900">Paused</h2>
            <a-button type="primary" size="large" block @click="setPaused(false)">
              Keep running
            </a-button>
            <a-button size="large" block @click="start">Start over</a-button>
          </div>
        </div>
      </template>

      <div v-else class="absolute inset-0 grid place-items-center p-3 sm:p-4">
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
        <GameStart v-else :best="best" @start="start" />
      </div>
    </div>
  </div>
</template>
