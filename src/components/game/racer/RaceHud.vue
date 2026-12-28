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
  <!-- Swipes on the picture change lane, so only the buttons take taps -->
  <div
    class="pointer-events-none absolute inset-0 isolate flex flex-col justify-between gap-2 p-2 sm:p-4"
  >
    <!-- Beside each other on wide screens, the question in the middle -->
    <div
      class="grid grid-cols-[1fr_auto] items-start gap-2 md:grid-cols-[1fr_minmax(0,28rem)_1fr] lg:grid-cols-[1fr_minmax(0,30rem)_1fr] md:gap-4"
      data-covers="top"
    >
      <RacePlace class="justify-self-start" :place="place" :cars="cars" />
      <GlassPanel
        :tone="tone"
        class="col-span-2 row-start-2 rounded-3xl px-3 pt-2 pb-2.5 transition-shadow md:col-span-1 md:col-start-2 md:row-start-1 md:px-5 md:py-3"
      >
        <RacePrompt
          :round="round"
          :chosen="chosen"
          :position="position"
          :total="total"
          :points="points"
          :combo="combo"
          :idle="progress > 0.1 ? 'Go for the finish line!' : 'Get ready…'"
        />
        <RouteMap class="mt-1.5 md:mt-2" :progress="progress" :rivals="rivals" />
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
    </div>

    <div
      class="grid grid-cols-2 items-end gap-x-4 gap-y-4 md:grid-cols-[1fr_minmax(0,36rem)_1fr] md:gap-y-0"
    >
      <GlassPanel
        class="flex items-center gap-2 justify-self-start rounded-2xl px-3 py-1.5 md:px-4"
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
      <Speedometer class="justify-self-end md:order-1" :speed="speed" :boost="boost" />
      <RaceLanes
        class="col-span-2 md:col-span-1"
        data-covers="bottom"
        :round="round"
        :lane="lane"
        :chosen="chosen"
        @choose="$emit('choose', $event)"
      />
    </div>
  </div>
</template>
