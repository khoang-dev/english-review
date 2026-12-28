<script setup lang="ts">
import { computed } from 'vue'
import { TrophyFilled } from '@ant-design/icons-vue'
import SpeakButton from '@/components/SpeakButton.vue'
import type { VocabWord } from '@/types/vocabulary'
import GlassPanel from './GlassPanel.vue'

/** After the finish, in front of the fireworks: your place, points and the words to look at again. */
const props = defineProps<{
  place: number
  cars: number
  /** Right words out of `total`. */
  score: number
  total: number
  points: number
  best: number
  newBest: boolean
  missed: VocabWord[]
}>()
defineEmits<{ again: []; garage: [] }>()

const endings: Record<string, string> = { one: 'st', two: 'nd', few: 'rd', other: 'th' }
const rules = new Intl.PluralRules('en', { type: 'ordinal' })
const ending = computed(() => endings[rules.select(props.place)])

/** Gold, silver and bronze. */
const medals = [
  'from-sun-200 to-ember-400',
  'from-white to-slate-400',
  'from-orange-200 to-orange-500',
]
const medal = computed(() => medals[props.place - 1] ?? 'from-white to-dusk-200')

const headline = computed(() => {
  if (props.place === 1) return 'You won the race!'
  if (props.place <= 3) return 'On the podium!'
  return props.place <= props.cars / 2 ? 'Good race!' : 'Good try!'
})
</script>

<template>
  <!-- Covers the whole picture, but lets drags through to it: they turn the car -->
  <div
    class="pointer-events-none absolute inset-0 flex flex-col justify-end p-3 pt-16 sm:p-4 sm:pt-18 md:flex-row md:items-center md:pt-4"
  >
    <GlassPanel
      as="section"
      aria-label="Result"
      class="pointer-events-auto flex max-h-[min(100%,30rem)] min-h-0 flex-col gap-2 rounded-3xl p-3 sm:gap-3 sm:p-4 md:max-h-full md:w-2/5 md:max-w-sm md:p-5 lg:p-6"
      data-covers="bottom"
      data-covers-wide="right"
    >
      <div
        class="flex items-center gap-3 md:[@media(min-height:40rem)]:flex-col md:[@media(min-height:40rem)]:gap-1 md:[@media(min-height:40rem)]:text-center"
      >
        <p
          :class="[
            'bg-linear-to-b bg-clip-text pr-1.5 text-6xl leading-13 font-black text-transparent italic md:leading-none lg:text-8xl',
            medal,
          ]"
        >
          {{ place }}<span class="text-3xl lg:text-5xl">{{ ending }}</span>
        </p>
        <div class="min-w-0">
          <h1 class="text-xl leading-tight font-black lg:text-2xl">{{ headline }}</h1>
          <p class="text-sm text-dusk-200 md:text-base">Place {{ place }} of {{ cars }}</p>
        </div>
      </div>

      <dl class="grid grid-cols-3 gap-2 text-center">
        <div class="flex flex-col-reverse justify-end rounded-2xl bg-white/8 px-1 py-1.5 md:py-2">
          <dt class="text-xs font-bold text-dusk-200">Words right</dt>
          <dd class="text-xl leading-tight font-black tabular-nums">{{ score }} / {{ total }}</dd>
        </div>
        <div class="flex flex-col-reverse justify-end rounded-2xl bg-white/8 px-1 py-1.5 md:py-2">
          <dt class="text-xs font-bold text-dusk-200">Points</dt>
          <dd class="text-xl leading-tight font-black tabular-nums">{{ points }}</dd>
        </div>
        <div
          :class="[
            'flex flex-col-reverse justify-end rounded-2xl px-1 py-1.5 md:py-2',
            newBest ? 'bg-ember-300 text-dusk-950' : 'bg-white/8',
          ]"
        >
          <dt
            :class="[
              'flex items-center justify-center gap-1 text-xs font-bold',
              newBest ? 'text-dusk-950' : 'text-dusk-200',
            ]"
          >
            <TrophyFilled /> {{ newBest ? 'New best!' : 'Best' }}
          </dt>
          <dd class="text-xl leading-tight font-black tabular-nums">{{ best }}</dd>
        </div>
      </dl>

      <section v-if="missed.length" class="flex min-h-0 flex-col">
        <h2 class="text-base font-extrabold">Words to remember</h2>
        <ul class="-mr-1 min-h-0 divide-y divide-white/10 overflow-y-auto overscroll-contain pr-1">
          <li v-for="word in missed" :key="word.word" class="flex items-center gap-2 py-1.5">
            <div class="min-w-0 flex-1 leading-snug">
              <p class="flex flex-wrap items-baseline gap-x-2 break-words">
                <span class="font-extrabold">{{ word.word }}</span>
                <span v-if="word.ipa" class="text-sm text-dusk-200">/{{ word.ipa }}/</span>
              </p>
              <p class="text-sm break-words" lang="vi">{{ word.meaning }}</p>
            </div>
            <SpeakButton :text="word.word" tone="white" />
          </li>
        </ul>
      </section>
      <p v-else class="text-center text-base font-bold text-emerald-300">
        Every word right. Perfect!
      </p>

      <div class="grid shrink-0 grid-cols-[3fr_2fr] gap-2">
        <button
          type="button"
          class="h-13 rounded-2xl bg-linear-to-r from-ember-400 to-ember-500 text-lg font-black text-dusk-950 transition hover:brightness-110 active:scale-98 active:brightness-95"
          @click="$emit('again')"
        >
          Race again
        </button>
        <button
          type="button"
          class="h-13 rounded-2xl bg-white/12 text-lg font-extrabold transition-colors hover:bg-white/20 active:bg-white/20"
          @click="$emit('garage')"
        >
          Garage
        </button>
      </div>
    </GlassPanel>
  </div>
</template>
