<script setup lang="ts">
import { computed } from 'vue'
import { FireFilled, PauseOutlined, SoundOutlined } from '@ant-design/icons-vue'
import type { GameRound } from '@/game/rounds'
import GlassPanel from './GlassPanel.vue'
import RaceLanes from './RaceLanes.vue'
import RacePlace from './RacePlace.vue'
import RacePrompt from './RacePrompt.vue'
import RoundButton from './RoundButton.vue'
import RouteMap from './RouteMap.vue'
import Speedometer from './Speedometer.vue'

/**
 * Everything on the screen during the race. Speed, boost and progress change ten times a second:
 * what doesn't show them is in a component of its own, which then isn't touched.
 */
const props = defineProps<{
  /** Undefined before the first question and after the last. */
  round: GameRound | undefined
  lane: number
  /** The lane driven through; null while the question is open. */
  chosen: number | null
  position: number
  total: number
  place: number
  cars: number
  speed: number
  boost: number
  progress: number
  rivals: number[]
  points: number
  combo: number
  sound: boolean
}>()
defineEmits<{ choose: [lane: number]; toggleSound: []; pause: [] }>()

const tone = computed(() => {
  if (!props.round || props.chosen === null) return 'plain'
  return props.chosen === props.round.answer ? 'right' : 'wrong'
})
</script>

<template>
  <!-- Swipes on the picture change lane, so only the buttons take taps. Points and speed are in the
       upper corners on phones, where they don't cover the car, and beside the lanes on wide screens -->
  <div
    class="pointer-events-none absolute inset-0 isolate grid overflow-clip grid-cols-[auto_minmax(0,1fr)_auto] grid-rows-[auto_auto_1fr] gap-2 p-2 sm:p-4 md:grid-cols-[1fr_minmax(0,36rem)_1fr] md:grid-rows-[auto_1fr] md:gap-4"
  >
    <RacePlace class="justify-self-start" :place="place" :cars="cars" />
    <GlassPanel
      class="flex h-11 flex-col justify-center rounded-2xl px-2 md:w-80 md:justify-self-center md:px-4"
      data-covers="top"
    >
      <RouteMap :progress="progress" :rivals="rivals" />
    </GlassPanel>
    <div class="flex gap-2 justify-self-end">
      <RoundButton
        :label="sound ? 'Turn sound off' : 'Turn sound on'"
        @click="$emit('toggleSound')"
      >
        <span class="relative grid place-items-center">
          <SoundOutlined />
          <!-- Struck through when off -->
          <span v-if="!sound" class="absolute h-0.5 w-6 rotate-45 rounded-full bg-rose-400" />
        </span>
      </RoundButton>
      <RoundButton label="Pause" @click="$emit('pause')"><PauseOutlined /></RoundButton>
    </div>

    <GlassPanel
      class="col-start-1 row-start-2 flex items-center gap-2 self-start justify-self-start rounded-2xl px-3 py-1.5 md:self-end md:px-4"
    >
      <p class="leading-none">
        <!-- A new key plays the pop again -->
        <span
          :key="points"
          class="block animate-pop text-2xl leading-none font-black italic tabular-nums motion-reduce:animate-none md:text-4xl"
          >{{ points }}</span
        >
        <span class="text-xs font-bold text-dusk-200 md:text-sm">points</span>
      </p>
      <p
        v-if="combo > 1"
        :key="combo"
        class="flex animate-pop items-center gap-0.5 text-base font-black text-ember-300 tabular-nums motion-reduce:animate-none md:text-xl"
        :aria-label="`${combo} right in a row`"
      >
        <FireFilled /> {{ combo }}
      </p>
    </GlassPanel>
    <Speedometer
      class="col-start-3 row-start-2 self-start justify-self-end md:self-end"
      :speed="speed"
      :boost="boost"
    />

    <!-- The question right above its answers: one glance is enough. The car drives on the upper edge
         of the buttons, so there is some room in between -->
    <div
      class="col-span-3 row-start-3 flex flex-col gap-3.5 self-end md:col-span-1 md:col-start-2 md:row-start-2"
      data-covers="bottom"
    >
      <GlassPanel :tone="tone" class="rounded-3xl px-3 py-2 transition-shadow md:px-5 md:py-3">
        <RacePrompt
          :round="round"
          :chosen="chosen"
          :position="position"
          :total="total"
          :points="points"
          :combo="combo"
          :idle="progress > 0.1 ? 'Go for the finish line!' : 'Get ready…'"
        />
      </GlassPanel>
      <RaceLanes :round="round" :lane="lane" :chosen="chosen" @choose="$emit('choose', $event)" />
    </div>
  </div>
</template>
