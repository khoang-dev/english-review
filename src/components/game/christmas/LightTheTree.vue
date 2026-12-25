<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CheckCircleFilled, TrophyFilled } from '@ant-design/icons-vue'
import { useChristmas } from '@/game/christmas/useChristmas'
import GameFrame from '@/components/game/GameFrame.vue'
import ChristmasHud from './ChristmasHud.vue'
import ChristmasOver from './ChristmasOver.vue'
import SpellingBoard from './SpellingBoard.vue'

const canvas = ref<HTMLCanvasElement | null>(null)
const {
  phase,
  loaded,
  paused,
  playing,
  unsupported,
  rounds,
  round,
  points,
  combo,
  right,
  best,
  newBest,
  sound,
  letters,
  tiles,
  filled,
  triesLeft,
  wrongTile,
  results,
  start,
  press,
  hint,
  setPaused,
  setInsets,
  toggleSound,
} = useChristmas(canvas)

/**
 * Tell the scene which part of it is covered, so the tree stands in the open part. Elements say
 * which side they cover with `data-covers`; on wide screens `data-covers-wide` takes over.
 */
function measure() {
  if (!canvas.value) return
  const box = canvas.value.getBoundingClientRect()
  const wide = window.matchMedia('(min-width: 48rem)').matches
  const insets = { top: 0, bottom: 0, left: 0 }
  for (const element of document.querySelectorAll<HTMLElement>('[data-covers]')) {
    const { top, bottom, right: edge } = element.getBoundingClientRect()
    const side = (wide && element.dataset.coversWide) || element.dataset.covers
    if (side === 'top') insets.top = Math.max(insets.top, bottom - box.top)
    if (side === 'bottom') insets.bottom = Math.max(insets.bottom, box.bottom - top)
    if (side === 'left') insets.left = Math.max(insets.left, edge - box.left)
  }
  setInsets(insets)
}
watch([phase, round, loaded], () => nextTick(measure))
const observer = new ResizeObserver(measure)
onMounted(() => canvas.value && observer.observe(canvas.value))
onBeforeUnmount(() => observer.disconnect())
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
      <canvas ref="canvas" class="absolute inset-0 size-full bg-night-900" aria-hidden="true" />
    </template>

    <template #play>
      <div
        v-if="phase === 'finale'"
        class="pointer-events-none absolute inset-x-0 top-0 animate-rise p-6 text-center"
        data-covers="top"
      >
        <p class="font-festive text-4xl text-snow text-shadow-lg sm:text-6xl">Merry Christmas!</p>
      </div>

      <div
        v-else-if="round"
        class="pointer-events-none absolute inset-0 flex flex-col justify-between gap-2 p-3 sm:p-4"
      >
        <div class="pointer-events-auto flex flex-col gap-2" data-covers="top">
          <ChristmasHud
            :total="rounds.length"
            :results="results"
            :points="points"
            :sound="sound"
            @toggle-sound="toggleSound"
            @pause="setPaused(true)"
          />
          <div
            class="mx-auto w-full max-w-md rounded-3xl bg-night-900/80 px-4 py-2.5 text-center ring-1 ring-white/15 backdrop-blur-md lg:-mt-13"
            role="status"
          >
            <p v-if="phase === 'spelling'" class="text-sm text-night-200">
              Spell the word that means… ({{ round.word.pos }})
            </p>
            <p
              v-else
              class="flex flex-wrap items-center justify-center gap-x-1.5 text-sm font-bold text-sun-200"
            >
              <template v-if="triesLeft">
                <CheckCircleFilled class="text-emerald-400!" />
                {{ combo > 1 ? `Lovely! ${combo} in a row` : 'Lovely!' }}
              </template>
              <template v-else>It's spelled</template>
              <span class="text-base font-extrabold text-white">{{ round.word.word }}</span>
            </p>
            <p class="text-lg leading-snug font-extrabold break-words text-snow">
              {{ round.word.meaning }}
            </p>
          </div>
        </div>
        <SpellingBoard
          class="pointer-events-auto mx-auto w-full max-w-lg"
          data-covers="bottom"
          :letters="letters"
          :filled="filled"
          :tiles="tiles"
          :tries-left="triesLeft"
          :wrong-tile="wrongTile"
          :solved="phase !== 'spelling'"
          @press="press"
          @hint="hint"
        />
      </div>
    </template>

    <template #menu>
      <div
        v-if="phase === 'over'"
        class="flex size-full min-h-0 animate-rise flex-col justify-end md:max-w-sm md:justify-center md:justify-self-start"
        data-covers-wide="left"
        data-covers="none"
      >
        <ChristmasOver
          class="max-h-2/3 md:max-h-full"
          data-covers="bottom"
          data-covers-wide="none"
          :rounds="rounds"
          :results="results"
          :score="right"
          :points="points"
          :best="best"
          :new-best="newBest"
          @start="start"
        />
      </div>
      <div
        v-else
        class="flex size-full animate-rise flex-col justify-between text-center text-snow md:max-w-sm md:justify-center md:gap-6 md:justify-self-start md:pl-4 md:text-left"
        data-covers="none"
        data-covers-wide="left"
      >
        <h1
          class="font-festive text-5xl leading-none font-normal text-shadow-lg md:text-7xl"
          data-covers="top"
          data-covers-wide="none"
        >
          Light the <span class="text-sun-300">Tree</span>
        </h1>
        <div
          class="flex flex-col gap-3 rounded-3xl bg-night-900/80 p-4 ring-1 ring-white/15 backdrop-blur-md md:p-5"
          data-covers="bottom"
          data-covers-wide="none"
        >
          <p class="text-base font-semibold text-balance">
            Spell eight English words. Every letter hangs a bauble, every word lights a row.
          </p>
          <p
            v-if="best"
            class="flex items-center justify-center gap-1.5 text-sm font-bold text-sun-200 md:justify-start"
          >
            <TrophyFilled /> Your best: {{ best }} points
          </p>
          <button
            type="button"
            class="h-13 w-full rounded-2xl border-b-4 border-berry-700 bg-berry-600 text-lg font-extrabold text-white hover:bg-berry-700 active:border-b-0 disabled:opacity-60"
            :disabled="!loaded"
            @click="start"
          >
            Start
          </button>
          <p class="hidden text-sm text-night-200 md:block">
            Click the letters or type them. No time limit.
          </p>
        </div>
      </div>
    </template>
  </GameFrame>
</template>
