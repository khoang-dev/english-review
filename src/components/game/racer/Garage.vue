<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { LeftOutlined, RightOutlined, TrophyFilled } from '@ant-design/icons-vue'
import SpeakButton from '@/components/SpeakButton.vue'
import { CARS } from '@/game/racer/cars'
import type { CarId, CarStats } from '@/game/racer/types'
import CarSilhouette from './CarSilhouette.vue'
import GlassPanel from './GlassPanel.vue'
import PaintSwatches from './PaintSwatches.vue'
import RoundButton from './RoundButton.vue'

/** Choose a car and its paint; the car itself turns in the 3D picture behind. */
const props = defineProps<{
  car: CarId
  paint: number
  best: number
  /** The rest of the road is still being built. */
  loading: boolean
}>()
const emit = defineEmits<{ car: [id: CarId]; paint: [index: number]; start: [] }>()

const index = computed(() =>
  Math.max(
    0,
    CARS.findIndex(({ id }) => id === props.car),
  ),
)
const spec = computed(() => CARS[index.value]!)

const stats: { key: keyof CarStats; label: string }[] = [
  { key: 'speed', label: 'Speed' },
  { key: 'boost', label: 'Boost' },
  { key: 'handling', label: 'Handling' },
]
const MAX_STAT = 5

function browse(step: number) {
  emit('car', CARS[(index.value + step + CARS.length) % CARS.length]!.id)
}

function onKeydown(event: KeyboardEvent) {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
  const target = event.target instanceof Element ? event.target : null
  if (target?.closest('input, textarea')) return
  if (event.key === 'ArrowLeft') browse(-1)
  else if (event.key === 'ArrowRight') browse(1)
  // Enter on a button presses that button
  else if (event.key === 'Enter' && !props.loading && !target?.closest('a, button')) emit('start')
  else return
  event.preventDefault()
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <!-- Covers the whole picture, but lets drags through to it: they turn the car -->
  <div
    class="pointer-events-none absolute inset-0 isolate flex flex-col gap-2 p-3 sm:p-4 md:flex-row md:gap-4"
  >
    <div class="flex min-h-0 min-w-0 flex-1 flex-col">
      <!-- Beside the link back on phones, below it on wide screens -->
      <div
        class="flex flex-col items-end self-end text-white text-shadow-[0_1px_2px,0_2px_14px] text-shadow-dusk-950/70 md:mt-14 md:items-start md:self-start"
        data-covers="top"
      >
        <h1
          class="flex h-11 items-center justify-end text-2xl leading-none font-black italic md:h-auto md:justify-start md:text-5xl lg:text-6xl"
        >
          <span>Sunset <span class="text-ember-300">Racer</span></span>
        </h1>
        <p
          class="w-fit rounded-full bg-dusk-950/80 px-3 py-1 text-sm font-bold text-shadow-none md:mt-3 md:px-4 md:py-1.5 md:text-lg"
        >
          Drive through the right word!
        </p>
      </div>

      <div class="flex flex-1 items-center justify-between">
        <RoundButton label="Previous car" @click="browse(-1)"><LeftOutlined /></RoundButton>
        <RoundButton label="Next car" @click="browse(1)"><RightOutlined /></RoundButton>
      </div>

      <div class="flex justify-center gap-2 pb-1 md:hidden" aria-hidden="true">
        <span
          v-for="(item, i) in CARS"
          :key="item.id"
          :class="[
            'h-1.5 rounded-full shadow-sm transition-all duration-300 motion-reduce:transition-none',
            i === index ? 'w-5 bg-ember-300' : 'w-1.5 bg-white/70',
          ]"
        />
      </div>
    </div>

    <GlassPanel
      as="section"
      aria-label="Your car"
      class="pointer-events-auto flex max-h-full flex-col gap-2 overflow-y-auto overscroll-contain rounded-3xl p-3 md:w-2/5 md:max-w-sm md:gap-4 md:self-center md:p-5 lg:p-6"
      data-covers="bottom"
      data-covers-wide="right"
    >
      <div>
        <div class="flex items-center gap-1">
          <h2 class="text-3xl leading-none font-black first-letter:uppercase lg:text-4xl">
            {{ spec.name }}
          </h2>
          <SpeakButton :text="spec.name" tone="white" />
          <p
            v-if="best"
            class="ml-auto flex items-center gap-1.5 text-sm font-bold whitespace-nowrap text-ember-300 md:hidden"
            :aria-label="`Your best: ${best} points`"
          >
            <TrophyFilled /> {{ best }}
          </p>
        </div>
        <p class="flex flex-wrap gap-x-2 text-base leading-tight">
          <span class="text-dusk-200">/{{ spec.ipa }}/</span>
          <span class="font-bold" lang="vi">{{ spec.meaning }}</span>
        </p>
      </div>

      <div class="hidden grid-cols-3 gap-1.5 md:[@media(min-height:44rem)]:grid lg:grid-cols-6">
        <button
          v-for="item in CARS"
          :key="item.id"
          type="button"
          :aria-label="item.name"
          :aria-pressed="item.id === car"
          :class="[
            'grid h-11 place-items-center rounded-xl px-1.5 transition-colors',
            item.id === car
              ? 'bg-ember-300/20 text-ember-300'
              : 'bg-white/8 text-dusk-200 hover:bg-white/15 active:bg-white/15',
          ]"
          @click="$emit('car', item.id)"
        >
          <CarSilhouette :car="item.id" class="w-full max-w-12" />
        </button>
      </div>

      <dl class="grid grid-cols-3 gap-3 md:grid-cols-1 md:gap-2">
        <div
          v-for="{ key, label } in stats"
          :key="key"
          class="flex flex-col gap-1.5 md:flex-row md:items-center"
        >
          <dt class="text-xs font-bold text-dusk-200 md:w-20 md:text-sm">{{ label }}</dt>
          <dd
            class="flex flex-1 gap-1"
            role="img"
            :aria-label="`${spec.stats[key]} of ${MAX_STAT}`"
          >
            <span
              v-for="n in MAX_STAT"
              :key="n"
              :class="[
                'h-1.5 flex-1 rounded-full transition-colors duration-300 motion-reduce:transition-none md:h-2',
                n <= spec.stats[key] ? 'bg-ember-400' : 'bg-white/15',
              ]"
            />
          </dd>
        </div>
      </dl>

      <PaintSwatches :paints="spec.paints" :chosen="paint" @choose="$emit('paint', $event)" />

      <p v-if="best" class="hidden items-center gap-1.5 text-sm font-bold text-ember-300 md:flex">
        <TrophyFilled /> Your best: {{ best }} points
      </p>

      <button
        type="button"
        :disabled="loading"
        :class="[
          'flex h-13 shrink-0 items-center justify-center gap-3 rounded-2xl text-lg font-black transition md:h-14 md:text-xl',
          loading
            ? 'bg-white/10 text-dusk-200'
            : 'bg-linear-to-r from-ember-400 to-ember-500 text-dusk-950 hover:brightness-110 active:scale-98 active:brightness-95',
        ]"
        @click="$emit('start')"
      >
        <template v-if="loading">
          <!-- Lane marks that light up one after the other -->
          <span class="flex gap-1" aria-hidden="true">
            <span
              class="h-1 w-3 animate-pulse rounded-full bg-ember-300 motion-reduce:animate-none"
            />
            <span
              class="h-1 w-3 animate-pulse rounded-full bg-ember-300 [animation-delay:0.3s] motion-reduce:animate-none"
            />
            <span
              class="h-1 w-3 animate-pulse rounded-full bg-ember-300 [animation-delay:0.6s] motion-reduce:animate-none"
            />
          </span>
          Building the road…
        </template>
        <template v-else>Start race</template>
      </button>
    </GlassPanel>
  </div>
</template>
