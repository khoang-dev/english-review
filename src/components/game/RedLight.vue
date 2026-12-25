<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRedLight } from '@/game/redLight/useRedLight'
import GameFrame from '@/components/game/GameFrame.vue'
import GameHud from '@/components/game/GameHud.vue'
import GameOver from '@/components/game/GameOver.vue'
import GamePrompt from '@/components/game/GamePrompt.vue'
import GameStart from '@/components/game/GameStart.vue'
import HoldButtons from '@/components/game/HoldButtons.vue'
import LightSign from '@/components/game/LightSign.vue'
import ProgressBar from '@/components/ui/ProgressBar.vue'

const canvas = ref<HTMLCanvasElement | null>(null)
const {
  phase,
  paused,
  playing,
  unsupported,
  rounds,
  round,
  index,
  light,
  timeLeft,
  lane,
  outcome,
  chosen,
  shots,
  hearts,
  points,
  combo,
  right,
  missed,
  best,
  newBest,
  sound,
  start,
  hold,
  release,
  setPaused,
  toggleSound,
} = useRedLight(canvas)

/** Why you were shot. */
const reason = computed(() => {
  if (outcome.value?.kind === 'caught') return 'You moved on red! It was'
  if (outcome.value?.kind === 'timeout') return "Time's up! It was"
  return 'Wrong word! It was'
})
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
      <canvas ref="canvas" class="absolute inset-0 size-full" aria-hidden="true" />
    </template>

    <template #play>
      <!-- Red glow while you must stand still -->
      <div
        :class="[
          'pointer-events-none absolute inset-0 rounded-3xl inset-shadow-[0_0_70px] inset-shadow-rose-600 transition-opacity duration-200',
          light === 'red' ? 'opacity-90' : 'opacity-0',
        ]"
      />
      <div
        v-if="shots"
        :key="shots"
        class="pointer-events-none absolute inset-0 animate-flash bg-rose-500 opacity-0"
      />

      <div
        v-if="round"
        class="pointer-events-none absolute inset-0 flex flex-col justify-between gap-2 p-3 sm:p-4"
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
          <!-- Between the two ends of the top row when there is room, so the doll stays in view -->
          <GamePrompt
            :round="round"
            :chosen="chosen"
            :combo="combo"
            :wrong-text="reason"
            class="lg:-mt-13"
          >
            <ProgressBar
              :percent="timeLeft * 100"
              label="Time left"
              size="sm"
              :tone="timeLeft < 0.3 ? 'danger' : 'sun'"
              class="mt-2"
            />
          </GamePrompt>
        </div>
        <div class="pointer-events-auto mx-auto flex w-full max-w-xl flex-col items-center gap-2">
          <LightSign v-if="phase === 'running'" :light="light" />
          <HoldButtons
            :round="round"
            :lane="lane"
            :chosen="chosen"
            :light="light"
            @hold="hold"
            @release="release"
          />
        </div>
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
        title="Red Light, Green Light"
        text="Run to the right English word before time runs out. If the doll sees you move on red, you get shot!"
        :best="best"
        @start="start"
      >
        <span class="md:hidden">Hold a word to run to it. Let go to stand still.</span>
        <span class="hidden md:inline">
          Hold a word, or key 1, 2 or 3, to run to it. Let go to stand still.
        </span>
      </GameStart>
    </template>
  </GameFrame>
</template>
